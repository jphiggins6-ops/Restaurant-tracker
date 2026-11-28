import type { ListStatus } from '../types';

export const STATUS_LABEL: Record<ListStatus, string> = {
  wishlist: 'Want to go',
  visited: 'Been there',
};

export function priceLabel(level?: number): string {
  return level ? '$'.repeat(Math.max(1, Math.min(4, level))) : '';
}

/** Google's PriceLevel enum (Places API New) to 1–4. */
export function priceFromGoogle(level?: string | null): number | undefined {
  switch (level) {
    case 'INEXPENSIVE':
      return 1;
    case 'MODERATE':
      return 2;
    case 'EXPENSIVE':
      return 3;
    case 'VERY_EXPENSIVE':
      return 4;
    default:
      return undefined;
  }
}

const GENERIC_TYPES = new Set([
  'restaurant',
  'food',
  'point_of_interest',
  'establishment',
  'store',
  'meal_takeaway',
  'meal_delivery',
  'food_store',
]);

const TYPE_LABELS: Record<string, string> = {
  cafe: 'Café',
  coffee_shop: 'Coffee',
  bar: 'Bar',
  pub: 'Pub',
  wine_bar: 'Wine bar',
  bakery: 'Bakery',
  ice_cream_shop: 'Ice cream',
  dessert_shop: 'Dessert',
  fast_food_restaurant: 'Fast food',
  fine_dining_restaurant: 'Fine dining',
  brunch_restaurant: 'Brunch',
  breakfast_restaurant: 'Breakfast',
  bar_and_grill: 'Bar & grill',
  steak_house: 'Steakhouse',
  barbecue_restaurant: 'BBQ',
  sandwich_shop: 'Sandwiches',
  hamburger_restaurant: 'Burgers',
  ramen_restaurant: 'Ramen',
  sushi_restaurant: 'Sushi',
  pizza_restaurant: 'Pizza',
  seafood_restaurant: 'Seafood',
  vegan_restaurant: 'Vegan',
  vegetarian_restaurant: 'Vegetarian',
  middle_eastern_restaurant: 'Middle Eastern',
};

function titleCase(s: string): string {
  return s
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** Picks a human-friendly cuisine from Google place types, e.g. "italian_restaurant" → "Italian". */
export function cuisineFromTypes(types?: string[] | null, primaryType?: string | null): string | undefined {
  const ordered = [primaryType, ...(types ?? [])].filter((t): t is string => !!t);
  for (const t of ordered) {
    if (GENERIC_TYPES.has(t)) continue;
    if (TYPE_LABELS[t]) return TYPE_LABELS[t];
    if (t.endsWith('_restaurant')) return titleCase(t.replace(/_restaurant$/, ''));
  }
  return undefined;
}

/** OpenStreetMap cuisine tag, e.g. "pizza;italian" → "Pizza, Italian". */
export function cuisineFromOsm(tag?: string): string | undefined {
  if (!tag) return undefined;
  return tag
    .split(';')
    .map((c) => titleCase(c.trim()))
    .filter(Boolean)
    .join(', ');
}

export function formatDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatRating(r?: number): string {
  return r == null ? '' : String(Math.round(r * 100) / 100);
}

export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(',')) {
    const t = raw.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

export function googleMapsLink(r: {
  name: string;
  address?: string;
  googlePlaceId?: string;
  googleMapsUrl?: string;
  lat?: number;
  lng?: number;
}): string {
  if (r.googleMapsUrl) return r.googleMapsUrl;
  const query = encodeURIComponent([r.name, r.address].filter(Boolean).join(', ') || `${r.lat},${r.lng}`);
  const placeId = r.googlePlaceId ? `&query_place_id=${encodeURIComponent(r.googlePlaceId)}` : '';
  return `https://www.google.com/maps/search/?api=1&query=${query}${placeId}`;
}

export function directionsLink(r: { name: string; address?: string; lat?: number; lng?: number; googlePlaceId?: string }): string {
  const dest = r.lat != null && r.lng != null ? `${r.lat},${r.lng}` : [r.name, r.address].filter(Boolean).join(', ');
  const placeId = r.googlePlaceId ? `&destination_place_id=${encodeURIComponent(r.googlePlaceId)}` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}${placeId}`;
}
