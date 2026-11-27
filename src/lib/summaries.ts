import type { Dish, Restaurant, Visit } from '../types';
import { distanceKm, type LatLng } from './geo';

export interface RestaurantSummary {
  r: Restaurant;
  visitCount: number;
  lastVisit?: string;
  /** Lower-cased text used for search: name, cuisine, address, tags, notes, dish names. */
  searchText: string;
  distanceKm?: number;
}

export type SortKey = 'recent' | 'name' | 'rating' | 'lastVisit' | 'visits' | 'distance';

export const SORT_LABELS: Record<SortKey, string> = {
  recent: 'Recently added',
  name: 'Name (A–Z)',
  rating: 'My rating',
  lastVisit: 'Last visited',
  visits: 'Most visited',
  distance: 'Nearest',
};

export function summarize(restaurants: Restaurant[], visits: Visit[], dishes: Dish[], here?: LatLng): RestaurantSummary[] {
  const visitInfo = new Map<string, { count: number; last?: string }>();
  for (const v of visits) {
    const info = visitInfo.get(v.restaurantId) ?? { count: 0 };
    info.count++;
    if (!info.last || v.date > info.last) info.last = v.date;
    visitInfo.set(v.restaurantId, info);
  }
  const dishText = new Map<string, string[]>();
  for (const d of dishes) dishText.set(d.restaurantId, [...(dishText.get(d.restaurantId) ?? []), d.name]);

  return restaurants.map((r) => {
    const info = visitInfo.get(r.id);
    return {
      r,
      visitCount: info?.count ?? 0,
      lastVisit: info?.last,
      searchText: [r.name, r.cuisine, r.address, r.notes, ...r.tags, ...(dishText.get(r.id) ?? [])].filter(Boolean).join(' ').toLowerCase(),
      distanceKm: here && r.lat != null && r.lng != null ? distanceKm(here, { lat: r.lat, lng: r.lng }) : undefined,
    };
  });
}

export interface Filters {
  status: 'wishlist' | 'visited' | 'all';
  query: string;
  /** Cuisine or tag (prefixed "c:" or "t:"). */
  facet?: string;
  minRating?: number;
}

export function applyFilters(items: RestaurantSummary[], f: Filters): RestaurantSummary[] {
  const terms = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(({ r, searchText }) => {
    if (f.status !== 'all' && r.status !== f.status) return false;
    if (f.minRating && (r.rating ?? 0) < f.minRating) return false;
    if (f.facet?.startsWith('c:') && r.cuisine?.toLowerCase() !== f.facet.slice(2).toLowerCase()) return false;
    if (f.facet?.startsWith('t:') && !r.tags.some((t) => t.toLowerCase() === f.facet!.slice(2).toLowerCase())) return false;
    return terms.every((t) => searchText.includes(t));
  });
}

export function sortSummaries(items: RestaurantSummary[], key: SortKey): RestaurantSummary[] {
  const byName = (a: RestaurantSummary, b: RestaurantSummary) => a.r.name.localeCompare(b.r.name, undefined, { sensitivity: 'base' });
  const sorted = [...items];
  switch (key) {
    case 'name':
      return sorted.sort(byName);
    case 'rating':
      return sorted.sort((a, b) => (b.r.rating ?? -1) - (a.r.rating ?? -1) || byName(a, b));
    case 'lastVisit':
      return sorted.sort((a, b) => (b.lastVisit ?? '').localeCompare(a.lastVisit ?? '') || byName(a, b));
    case 'visits':
      return sorted.sort((a, b) => b.visitCount - a.visitCount || byName(a, b));
    case 'distance':
      return sorted.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || byName(a, b));
    case 'recent':
    default:
      return sorted.sort((a, b) => b.r.createdAt - a.r.createdAt);
  }
}

/** Cuisines and tags in use, most common first. */
export function facets(restaurants: Restaurant[]): { key: string; label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  const bump = (key: string, label: string) => {
    const e = counts.get(key) ?? { label, count: 0 };
    e.count++;
    counts.set(key, e);
  };
  for (const r of restaurants) {
    if (r.cuisine) bump(`c:${r.cuisine.toLowerCase()}`, r.cuisine);
    for (const t of r.tags) bump(`t:${t.toLowerCase()}`, `#${t}`);
  }
  return [...counts.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
