import { db as defaultDb, type TrackerDB } from '../db';
import type { Dish, Photo, Restaurant, Visit } from '../types';

export const BACKUP_APP = 'restaurant-tracker';
export const BACKUP_VERSION = 1;

type PhotoRecord = Omit<Photo, 'blob' | 'thumb'> & { type: string; data: string; thumbData?: string };

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  restaurants: Restaurant[];
  visits: Visit[];
  dishes: Dish[];
  photos: PhotoRecord[];
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createBackup(includePhotos = true, database: TrackerDB = defaultDb): Promise<Backup> {
  const [restaurants, visits, dishes, photos] = await Promise.all([
    database.restaurants.toArray(),
    database.visits.toArray(),
    database.dishes.toArray(),
    includePhotos ? database.photos.toArray() : Promise.resolve([] as Photo[]),
  ]);
  const photoRecords: PhotoRecord[] = [];
  for (const { blob, thumb, ...meta } of photos) {
    photoRecords.push({
      ...meta,
      type: blob.type || 'image/jpeg',
      data: bytesToBase64(new Uint8Array(await blob.arrayBuffer())),
      thumbData: thumb ? bytesToBase64(new Uint8Array(await thumb.arrayBuffer())) : undefined,
    });
  }
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    restaurants,
    visits,
    dishes,
    photos: photoRecords,
  };
}

export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a valid backup (it is not JSON).');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== BACKUP_APP || !Array.isArray(b.restaurants)) {
    throw new Error('That file is not a Restaurant Tracker backup.');
  }
  if ((b.version ?? 0) > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Update the app and try again.');
  }
  return {
    app: BACKUP_APP,
    version: b.version ?? 1,
    exportedAt: b.exportedAt ?? '',
    restaurants: b.restaurants.map((r) => ({ ...r, tags: Array.isArray(r.tags) ? r.tags : [] })),
    visits: Array.isArray(b.visits) ? b.visits : [],
    dishes: Array.isArray(b.dishes) ? b.dishes : [],
    photos: Array.isArray(b.photos) ? b.photos : [],
  };
}

export interface ImportResult {
  restaurants: number;
  visits: number;
  dishes: number;
  photos: number;
}

/**
 * Restores a backup. "merge" keeps your current data and adds records from the file, matching by id
 * so importing the same backup twice doesn't create duplicates. When a record exists in both, the
 * more recently edited copy wins, so two people can swap backups to combine their lists.
 * "replace" wipes everything first.
 */
export async function importBackup(backup: Backup, mode: 'merge' | 'replace', database: TrackerDB = defaultDb): Promise<ImportResult> {
  const photos: Photo[] = backup.photos.map(({ data, thumbData, type, ...meta }) => ({
    ...meta,
    blob: new Blob([base64ToBytes(data)], { type }),
    thumb: thumbData ? new Blob([base64ToBytes(thumbData)], { type: 'image/jpeg' }) : undefined,
  }));
  await database.transaction('rw', [database.restaurants, database.visits, database.dishes, database.photos], async () => {
    if (mode === 'replace') {
      await Promise.all([database.restaurants.clear(), database.visits.clear(), database.dishes.clear(), database.photos.clear()]);
    }
    const newer = async <T extends { id: string; updatedAt: number }>(
      table: { bulkGet(ids: string[]): Promise<(T | undefined)[]> },
      items: T[],
    ) => {
      if (mode === 'replace') return items;
      const current = await table.bulkGet(items.map((i) => i.id));
      return items.filter((item, i) => !current[i] || (item.updatedAt ?? 0) >= (current[i]!.updatedAt ?? 0));
    };
    await database.restaurants.bulkPut(await newer(database.restaurants, backup.restaurants));
    await database.visits.bulkPut(await newer(database.visits, backup.visits));
    await database.dishes.bulkPut(await newer(database.dishes, backup.dishes));
    const existingPhotos = mode === 'replace' ? [] : await database.photos.bulkGet(photos.map((p) => p.id));
    await database.photos.bulkPut(photos.filter((_, i) => !existingPhotos[i]));
  });
  return {
    restaurants: backup.restaurants.length,
    visits: backup.visits.length,
    dishes: backup.dishes.length,
    photos: photos.length,
  };
}
