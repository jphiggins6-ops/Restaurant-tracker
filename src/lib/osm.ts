import type { PlaceCandidate } from '../types';
import { cuisineFromOsm } from './format';
import type { LatLng } from './geo';

/**
 * Free place search using OpenStreetMap's Nominatim service. Used when no Google key is set.
 * Nominatim asks for at most one request per second and no search-as-you-type, so we only
 * search when the user submits.
 */

interface NominatimResult {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
  extratags?: Record<string, string> | null;
  address?: Record<string, string>;
}

function shortAddress(r: NominatimResult): string {
  const a = r.address;
  if (!a) return r.display_name;
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const city = a.city || a.town || a.village || a.suburb || a.county;
  const parts = [street, city, a.state, a.country].filter(Boolean);
  return parts.length ? parts.join(', ') : r.display_name;
}

export async function searchOsm(query: string, near?: LatLng): Promise<PlaceCandidate[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '10',
    addressdetails: '1',
    extratags: '1',
  });
  if (near) {
    // Prefer (but don't restrict to) results within roughly 50 km.
    const d = 0.45;
    params.set('viewbox', [near.lng - d, near.lat + d, near.lng + d, near.lat - d].join(','));
  }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Search failed (${res.status}). Try again in a moment.`);
  const results = (await res.json()) as NominatimResult[];
  return results.map((r) => {
    const tags = r.extratags ?? {};
    return {
      source: 'osm' as const,
      name: r.name || r.display_name.split(',')[0],
      address: shortAddress(r),
      lat: Number(r.lat),
      lng: Number(r.lon),
      cuisine: cuisineFromOsm(tags.cuisine),
      website: tags.website || tags['contact:website'] || undefined,
      phone: tags.phone || tags['contact:phone'] || undefined,
    };
  });
}
