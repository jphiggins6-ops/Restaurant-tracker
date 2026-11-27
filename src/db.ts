import Dexie, { type EntityTable } from 'dexie';
import type { Dish, ListStatus, Photo, Restaurant, Visit } from './types';

export class TrackerDB extends Dexie {
  restaurants!: EntityTable<Restaurant, 'id'>;
  visits!: EntityTable<Visit, 'id'>;
  dishes!: EntityTable<Dish, 'id'>;
  photos!: EntityTable<Photo, 'id'>;

  constructor(name = 'restaurant-tracker') {
    super(name);
    this.version(1).stores({
      restaurants: 'id, status, name, rating, createdAt, googlePlaceId, coverPhotoId',
      visits: 'id, restaurantId, date',
      dishes: 'id, restaurantId, visitId, name',
      photos: 'id, restaurantId, visitId, dishId, createdAt, [restaurantId+createdAt]',
    });
  }
}

export const db = new TrackerDB();

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type RestaurantInput = Omit<Restaurant, 'id' | 'createdAt' | 'updatedAt' | 'tags'> & { tags?: string[] };

export async function addRestaurant(input: RestaurantInput, database: TrackerDB = db): Promise<string> {
  const now = Date.now();
  const id = newId();
  await database.restaurants.add({ ...input, tags: input.tags ?? [], id, createdAt: now, updatedAt: now });
  return id;
}

export async function updateRestaurant(id: string, changes: Partial<Restaurant>, database: TrackerDB = db) {
  await database.restaurants.update(id, { ...changes, updatedAt: Date.now() });
}

export async function setStatus(id: string, status: ListStatus, database: TrackerDB = db) {
  await updateRestaurant(id, { status }, database);
}

export async function deleteRestaurant(id: string, database: TrackerDB = db) {
  await database.transaction('rw', [database.restaurants, database.visits, database.dishes, database.photos], async () => {
    await database.visits.where('restaurantId').equals(id).delete();
    await database.dishes.where('restaurantId').equals(id).delete();
    await database.photos.where('restaurantId').equals(id).delete();
    await database.restaurants.delete(id);
  });
}

export interface DishDraft {
  id?: string;
  name: string;
  rating?: number;
  price?: string;
  notes?: string;
  orderAgain?: boolean;
  /** Photos (already resized) to attach to this dish. */
  newPhotos?: PhotoDraft[];
}

export interface PhotoDraft {
  blob: Blob;
  thumb?: Blob;
  width: number;
  height: number;
}

export interface VisitDraft {
  id?: string;
  restaurantId: string;
  date: string;
  rating?: number;
  companions?: string;
  occasion?: string;
  notes?: string;
  dishes: DishDraft[];
  newPhotos: PhotoDraft[];
  /** Photo ids to remove (when editing). */
  removedPhotoIds?: string[];
}

/**
 * Creates or updates a visit together with its dishes and photos.
 * Logging a visit moves the restaurant to the "Been there" list.
 */
export async function saveVisit(draft: VisitDraft, database: TrackerDB = db): Promise<string> {
  const now = Date.now();
  const visitId = draft.id ?? newId();
  await database.transaction('rw', [database.restaurants, database.visits, database.dishes, database.photos], async () => {
    const existing = draft.id ? await database.visits.get(draft.id) : undefined;
    await database.visits.put({
      id: visitId,
      restaurantId: draft.restaurantId,
      date: draft.date,
      rating: draft.rating,
      companions: draft.companions?.trim() || undefined,
      occasion: draft.occasion?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });

    // Dishes: upsert the ones in the draft, delete the ones that were removed.
    const previousDishes = await database.dishes.where('visitId').equals(visitId).toArray();
    const keptIds = new Set<string>();
    for (const d of draft.dishes) {
      if (!d.name.trim()) continue;
      const dishId = d.id ?? newId();
      keptIds.add(dishId);
      const prev = previousDishes.find((p) => p.id === dishId);
      await database.dishes.put({
        id: dishId,
        restaurantId: draft.restaurantId,
        visitId,
        name: d.name.trim(),
        rating: d.rating,
        price: d.price?.trim() || undefined,
        notes: d.notes?.trim() || undefined,
        orderAgain: d.orderAgain,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      });
      for (const p of d.newPhotos ?? []) {
        await database.photos.add({ id: newId(), restaurantId: draft.restaurantId, visitId, dishId, ...p, createdAt: Date.now() });
      }
    }
    const removedDishIds = previousDishes.filter((p) => !keptIds.has(p.id)).map((p) => p.id);
    if (removedDishIds.length) {
      await database.dishes.bulkDelete(removedDishIds);
      // Keep the photos, but detach them from the deleted dishes.
      await database.photos
        .where('dishId')
        .anyOf(removedDishIds)
        .modify((p) => {
          delete p.dishId;
        });
    }

    for (const p of draft.newPhotos) {
      await database.photos.add({ id: newId(), restaurantId: draft.restaurantId, visitId, ...p, createdAt: Date.now() });
    }
    if (draft.removedPhotoIds?.length) await database.photos.bulkDelete(draft.removedPhotoIds);

    const restaurant = await database.restaurants.get(draft.restaurantId);
    if (restaurant) {
      const changes: Partial<Restaurant> = { updatedAt: now };
      if (restaurant.status !== 'visited') changes.status = 'visited';
      // First rating you give a place on a visit becomes its overall rating (you can change it later).
      if (restaurant.rating == null && draft.rating != null) changes.rating = draft.rating;
      await database.restaurants.update(restaurant.id, changes);
    }
  });
  return visitId;
}

export async function deleteVisit(visitId: string, database: TrackerDB = db) {
  await database.transaction('rw', [database.visits, database.dishes, database.photos], async () => {
    await database.dishes.where('visitId').equals(visitId).delete();
    await database.photos.where('visitId').equals(visitId).delete();
    await database.visits.delete(visitId);
  });
}

export async function addPhotos(restaurantId: string, photos: PhotoDraft[], database: TrackerDB = db) {
  const now = Date.now();
  await database.photos.bulkAdd(photos.map((p, i) => ({ id: newId(), restaurantId, ...p, createdAt: now + i })));
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}

export interface StandaloneDishDraft extends DishDraft {
  restaurantId: string;
  visitId?: string;
}

/** Adds or edits a single dish from the restaurant page (optionally linked to a visit). */
export async function saveDish(draft: StandaloneDishDraft, database: TrackerDB = db): Promise<string> {
  const now = Date.now();
  const id = draft.id ?? newId();
  await database.transaction('rw', [database.dishes, database.photos, database.restaurants], async () => {
    const prev = draft.id ? await database.dishes.get(draft.id) : undefined;
    await database.dishes.put({
      id,
      restaurantId: draft.restaurantId,
      visitId: draft.visitId || undefined,
      name: draft.name.trim(),
      rating: draft.rating,
      price: draft.price?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      orderAgain: draft.orderAgain,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    });
    for (const p of draft.newPhotos ?? []) {
      await database.photos.add({
        id: newId(),
        restaurantId: draft.restaurantId,
        visitId: draft.visitId || undefined,
        dishId: id,
        ...p,
        createdAt: Date.now(),
      });
    }
    await database.restaurants.update(draft.restaurantId, { updatedAt: now });
  });
  return id;
}

export async function deleteDish(id: string, database: TrackerDB = db) {
  await database.transaction('rw', [database.dishes, database.photos], async () => {
    await database.photos.where('dishId').equals(id).delete();
    await database.dishes.delete(id);
  });
}

export async function deletePhoto(id: string, database: TrackerDB = db) {
  await database.photos.delete(id);
  await database.restaurants
    .where('coverPhotoId')
    .equals(id)
    .modify((r) => {
      delete r.coverPhotoId;
    });
}
