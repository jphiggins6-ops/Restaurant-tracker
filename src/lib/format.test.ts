import { describe, expect, it } from 'vitest';
import { cuisineFromOsm, cuisineFromTypes, directionsLink, googleMapsLink, parseTags, priceFromGoogle } from './format';

describe('cuisineFromTypes', () => {
  it('prefers the specific restaurant type', () => {
    expect(cuisineFromTypes(['restaurant', 'italian_restaurant', 'food'])).toBe('Italian');
    expect(cuisineFromTypes(['restaurant'], 'sushi_restaurant')).toBe('Sushi');
    expect(cuisineFromTypes(['cafe', 'food'])).toBe('Café');
    expect(cuisineFromTypes(['south_indian_restaurant'])).toBe('South Indian');
    expect(cuisineFromTypes(['restaurant', 'point_of_interest'])).toBeUndefined();
  });
});

describe('cuisineFromOsm', () => {
  it('formats semicolon lists', () => {
    expect(cuisineFromOsm('pizza;italian')).toBe('Pizza, Italian');
    expect(cuisineFromOsm(undefined)).toBeUndefined();
  });
});

describe('priceFromGoogle', () => {
  it('maps the enum to dollar signs', () => {
    expect(priceFromGoogle('MODERATE')).toBe(2);
    expect(priceFromGoogle('VERY_EXPENSIVE')).toBe(4);
    expect(priceFromGoogle('FREE')).toBeUndefined();
    expect(priceFromGoogle(undefined)).toBeUndefined();
  });
});

describe('parseTags', () => {
  it('trims and de-duplicates case-insensitively', () => {
    expect(parseTags(' brunch, Patio ,brunch,, patio, date night')).toEqual(['brunch', 'Patio', 'date night']);
  });
});

describe('links', () => {
  it('uses the stored Google Maps URL when there is one', () => {
    expect(googleMapsLink({ name: 'X', googleMapsUrl: 'https://maps.google.com/?cid=1' })).toBe('https://maps.google.com/?cid=1');
  });
  it('builds a search link with the place id', () => {
    const link = googleMapsLink({ name: 'Bar & Grill', address: '1 Main St', googlePlaceId: 'abc' });
    expect(link).toBe('https://www.google.com/maps/search/?api=1&query=Bar%20%26%20Grill%2C%201%20Main%20St&query_place_id=abc');
  });
  it('builds directions from coordinates', () => {
    expect(directionsLink({ name: 'X', lat: 1.5, lng: -2 })).toBe('https://www.google.com/maps/dir/?api=1&destination=1.5%2C-2');
  });
});
