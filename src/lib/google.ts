import type { PlaceCandidate } from '../types';
import { cuisineFromTypes, priceFromGoogle } from './format';
import type { LatLng } from './geo';
import { effectiveGoogleKey } from './settings';

/**
 * Google Maps Platform integration (optional).
 *
 * Uses the Maps JavaScript API's Places library (Places API "New"), which is built for
 * browser use with an HTTP-referrer-restricted key. Only the Place ID is stored long-term;
 * photos are fetched fresh when you open a restaurant, as Google's terms require.
 */

let loadPromise: Promise<google.maps.PlacesLibrary> | null = null;
let authFailed = false;

declare global {
  interface Window {
    __rtGoogleReady?: () => void;
    gm_authFailure?: () => void;
  }
}

export function hasGoogleKey(): boolean {
  return !!effectiveGoogleKey();
}

export class GoogleError extends Error {}

function loadPlaces(): Promise<google.maps.PlacesLibrary> {
  const key = effectiveGoogleKey();
  if (!key) return Promise.reject(new GoogleError('Add a Google Maps API key in Settings to search Google.'));
  if (authFailed) return Promise.reject(new GoogleError('Google rejected the API key. Check it in Settings.'));
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<google.maps.PlacesLibrary>((resolve, reject) => {
    window.gm_authFailure = () => {
      authFailed = true;
      loadPromise = null;
      reject(new GoogleError('Google rejected the API key. Check it in Settings.'));
    };
    window.__rtGoogleReady = () => {
      google.maps
        .importLibrary('places')
        .then((lib) => resolve(lib as google.maps.PlacesLibrary))
        .catch(reject);
    };
    const script = document.createElement('script');
    const params = new URLSearchParams({ key, v: 'weekly', loading: 'async', callback: '__rtGoogleReady' });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      loadPromise = null;
      script.remove();
      reject(new GoogleError('Could not load Google Maps. Check your connection.'));
    };
    document.head.appendChild(script);
  });
  return loadPromise;
}

const SEARCH_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'photos',
  'rating',
  'userRatingCount',
  'priceLevel',
  'primaryType',
  'types',
  'websiteURI',
  'nationalPhoneNumber',
  'googleMapsURI',
];

function toCandidate(p: google.maps.places.Place): PlaceCandidate {
  const loc = p.location;
  return {
    source: 'google',
    name: p.displayName ?? 'Unnamed place',
    address: p.formattedAddress ?? undefined,
    lat: loc?.lat(),
    lng: loc?.lng(),
    cuisine: cuisineFromTypes(p.types, p.primaryType),
    priceLevel: priceFromGoogle(p.priceLevel as string | null | undefined),
    website: p.websiteURI ?? undefined,
    phone: p.nationalPhoneNumber ?? undefined,
    googlePlaceId: p.id,
    googleMapsUrl: p.googleMapsURI ?? undefined,
    googleRating: p.rating ?? undefined,
    googleRatingCount: p.userRatingCount ?? undefined,
    previewPhotoUrl: p.photos?.[0]?.getURI({ maxWidth: 240, maxHeight: 240 }),
  };
}

export async function searchGoogle(query: string, near?: LatLng): Promise<PlaceCandidate[]> {
  const { Place } = await loadPlaces();
  const request: google.maps.places.SearchByTextRequest = {
    textQuery: query,
    fields: SEARCH_FIELDS,
    maxResultCount: 10,
  };
  if (near) request.locationBias = { center: near, radius: 30000 };
  try {
    const { places } = await Place.searchByText(request);
    return places.map(toCandidate);
  } catch (err) {
    if (authFailed) throw new GoogleError('Google rejected the API key. Check it in Settings.');
    const message = err instanceof Error ? err.message : String(err);
    throw new GoogleError(`Google search failed: ${message}`);
  }
}

export interface GooglePhoto {
  url: string;
  fullUrl: string;
  attributions: { name: string; uri?: string }[];
}

const photoCache = new Map<string, Promise<GooglePhoto[]>>();

/** Each photo shown is a billable Places request, so keep it to a handful per restaurant. */
const MAX_PHOTOS = 6;

export function fetchGooglePhotos(placeId: string): Promise<GooglePhoto[]> {
  const cached = photoCache.get(placeId);
  if (cached) return cached;
  const promise = (async () => {
    const { Place } = await loadPlaces();
    const place = new Place({ id: placeId });
    await place.fetchFields({ fields: ['photos'] });
    return (place.photos ?? []).slice(0, MAX_PHOTOS).map((ph) => ({
      url: ph.getURI({ maxWidth: 600, maxHeight: 600 }),
      fullUrl: ph.getURI({ maxWidth: 1600, maxHeight: 1600 }),
      attributions: (ph.authorAttributions ?? []).map((a) => ({ name: a.displayName, uri: a.uri ?? undefined })),
    }));
  })();
  photoCache.set(placeId, promise);
  promise.catch(() => photoCache.delete(placeId));
  return promise;
}
