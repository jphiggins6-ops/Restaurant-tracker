export type ListStatus = 'wishlist' | 'visited';

export interface Restaurant {
  id: string;
  name: string;
  status: ListStatus;
  /** Your overall rating, 0.5–5 in half-star steps. */
  rating?: number;
  cuisine?: string;
  /** 1–4 ($ to $$$$). */
  priceLevel?: number;
  address?: string;
  lat?: number;
  lng?: number;
  website?: string;
  phone?: string;
  notes?: string;
  tags: string[];
  /** Google Place ID; used to load Google photos and link to Google Maps. */
  googlePlaceId?: string;
  googleMapsUrl?: string;
  /** Rating shown on Google at the time the place was added. */
  googleRating?: number;
  googleRatingCount?: number;
  /** Optional photo to show on cards; otherwise the newest of your photos is used. */
  coverPhotoId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Visit {
  id: string;
  restaurantId: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  rating?: number;
  companions?: string;
  occasion?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Dish {
  id: string;
  restaurantId: string;
  visitId?: string;
  name: string;
  rating?: number;
  price?: string;
  notes?: string;
  orderAgain?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Photo {
  id: string;
  restaurantId: string;
  visitId?: string;
  dishId?: string;
  blob: Blob;
  /** Small version (about 480px) for lists and grids. */
  thumb?: Blob;
  width: number;
  height: number;
  caption?: string;
  createdAt: number;
}

/** A place returned from Google or OpenStreetMap search, before it is saved. */
export interface PlaceCandidate {
  source: 'google' | 'osm';
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  cuisine?: string;
  priceLevel?: number;
  website?: string;
  phone?: string;
  googlePlaceId?: string;
  googleMapsUrl?: string;
  googleRating?: number;
  googleRatingCount?: number;
  /** Preview image URL (Google only). */
  previewPhotoUrl?: string;
}
