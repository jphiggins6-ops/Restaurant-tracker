import type { Dish, Restaurant, Visit } from '../types';
import { STATUS_LABEL, formatRating, googleMapsLink, priceLabel } from './format';

export interface ExportData {
  restaurants: Restaurant[];
  visits: Visit[];
  dishes: Dish[];
}

type Cell = string | number | boolean | undefined | null;

function csvCell(value: Cell): string {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  let s = value;
  // Stop spreadsheet apps from treating text like "=SUM(...)" as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  // BOM so Excel opens accented characters correctly.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function byRestaurant<T extends { restaurantId: string }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const list = map.get(item.restaurantId);
    if (list) list.push(item);
    else map.set(item.restaurantId, [item]);
  }
  return map;
}

/** Best-rated dishes at a restaurant, one entry per dish name. */
export function topDishes(dishes: Dish[], limit = 5): { name: string; rating?: number; count: number }[] {
  const groups = new Map<string, { name: string; ratings: number[]; count: number }>();
  for (const d of dishes) {
    const key = d.name.trim().toLowerCase();
    const g = groups.get(key) ?? { name: d.name.trim(), ratings: [], count: 0 };
    g.count++;
    if (d.rating != null) g.ratings.push(d.rating);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({
      name: g.name,
      count: g.count,
      rating: g.ratings.length ? Math.round((g.ratings.reduce((a, b) => a + b, 0) / g.ratings.length) * 100) / 100 : undefined,
    }))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function visitDates(visits: Visit[] = []): { first?: string; last?: string } {
  if (!visits.length) return {};
  const dates = visits.map((v) => v.date).sort();
  return { first: dates[0], last: dates[dates.length - 1] };
}

export function restaurantsCsv({ restaurants, visits, dishes }: ExportData): string {
  const visitsBy = byRestaurant(visits);
  const dishesBy = byRestaurant(dishes);
  const header = [
    'Name',
    'List',
    'My rating',
    'Cuisine',
    'Price',
    'Tags',
    'Address',
    'Latitude',
    'Longitude',
    'Visits',
    'First visit',
    'Last visit',
    'Top dishes',
    'Notes',
    'Website',
    'Phone',
    'Google rating',
    'Google Maps link',
    'Added',
  ];
  const rows = restaurants.map((r) => {
    const v = visitsBy.get(r.id) ?? [];
    const { first, last } = visitDates(v);
    const top = topDishes(dishesBy.get(r.id) ?? [])
      .map((d) => (d.rating != null ? `${d.name} (${formatRating(d.rating)}★)` : d.name))
      .join('; ');
    return [
      r.name,
      STATUS_LABEL[r.status],
      r.rating,
      r.cuisine,
      priceLabel(r.priceLevel),
      r.tags.join(', '),
      r.address,
      r.lat,
      r.lng,
      v.length,
      first,
      last,
      top,
      r.notes,
      r.website,
      r.phone,
      r.googleRating,
      googleMapsLink(r),
      new Date(r.createdAt).toISOString().slice(0, 10),
    ];
  });
  return toCsv(header, rows);
}

export function dishesCsv({ restaurants, visits, dishes }: ExportData): string {
  const names = new Map(restaurants.map((r) => [r.id, r.name]));
  const visitDate = new Map(visits.map((v) => [v.id, v.date]));
  const rows = dishes
    .filter((d) => names.has(d.restaurantId))
    .map((d) => ({ d, date: d.visitId ? visitDate.get(d.visitId) : undefined }))
    .sort((a, b) => names.get(a.d.restaurantId)!.localeCompare(names.get(b.d.restaurantId)!) || (b.date ?? '').localeCompare(a.date ?? ''))
    .map(({ d, date }) => [names.get(d.restaurantId), d.name.trim(), d.rating, d.orderAgain, d.price, date, d.notes]);
  return toCsv(['Restaurant', 'Dish', 'Rating', 'Would order again', 'Price', 'Visit date', 'Notes'], rows);
}

export function visitsCsv({ restaurants, visits, dishes }: ExportData): string {
  const names = new Map(restaurants.map((r) => [r.id, r.name]));
  const dishesByVisit = new Map<string, Dish[]>();
  for (const d of dishes) {
    if (!d.visitId) continue;
    dishesByVisit.set(d.visitId, [...(dishesByVisit.get(d.visitId) ?? []), d]);
  }
  const rows = visits
    .filter((v) => names.has(v.restaurantId))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((v) => [
      names.get(v.restaurantId),
      v.date,
      v.rating,
      v.companions,
      v.occasion,
      (dishesByVisit.get(v.id) ?? [])
        .map((d) => (d.rating != null ? `${d.name.trim()} (${formatRating(d.rating)}★)` : d.name.trim()))
        .join('; '),
      v.notes,
    ]);
  return toCsv(['Restaurant', 'Date', 'Rating', 'With', 'Occasion', 'Dishes', 'Notes'], rows);
}

function xml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
}

/** KML file you can import into Google My Maps or Google Earth. */
export function restaurantsKml({ restaurants, visits, dishes }: ExportData, title = 'Restaurant Tracker'): string {
  const visitsBy = byRestaurant(visits);
  const dishesBy = byRestaurant(dishes);
  const placemark = (r: Restaurant) => {
    const v = visitsBy.get(r.id) ?? [];
    const { last } = visitDates(v);
    const lines = [
      r.rating != null ? `My rating: ${formatRating(r.rating)}/5` : '',
      [r.cuisine, priceLabel(r.priceLevel)].filter(Boolean).join(' · '),
      r.address ?? '',
      v.length ? `Visits: ${v.length}${last ? ` (last ${last})` : ''}` : '',
      topDishes(dishesBy.get(r.id) ?? [])
        .map((d) => (d.rating != null ? `${d.name} (${formatRating(d.rating)}★)` : d.name))
        .join('; '),
      r.tags.length ? `Tags: ${r.tags.join(', ')}` : '',
      r.notes ?? '',
    ].filter(Boolean);
    return [
      '    <Placemark>',
      `      <name>${xml(r.name)}</name>`,
      `      <description>${xml(lines.join('\n'))}</description>`,
      `      <styleUrl>#${r.status}</styleUrl>`,
      `      <Point><coordinates>${r.lng},${r.lat},0</coordinates></Point>`,
      '    </Placemark>',
    ].join('\n');
  };
  const located = restaurants.filter((r) => r.lat != null && r.lng != null);
  const folder = (status: Restaurant['status']) => {
    const items = located.filter((r) => r.status === status);
    if (!items.length) return '';
    return [`  <Folder>`, `    <name>${xml(STATUS_LABEL[status])}</name>`, ...items.map(placemark), '  </Folder>'].join('\n');
  };
  const style = (id: string, color: string) =>
    `  <Style id="${id}"><IconStyle><color>${color}</color><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle></Style>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '<Document>',
    `  <name>${xml(title)}</name>`,
    // KML colours are aabbggrr.
    style('wishlist', 'ff0b9ef5'),
    style('visited', 'ff3d8a16'),
    folder('wishlist'),
    folder('visited'),
    '</Document>',
    '</kml>',
    '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

export function downloadFile(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Uses the phone's share sheet when it can share files (e.g. AirDrop, Messages, Drive). */
export async function shareFile(filename: string, content: BlobPart, type: string): Promise<boolean> {
  const file = new File([content], filename, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return true;
    }
  }
  return false;
}

export function dateStamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
