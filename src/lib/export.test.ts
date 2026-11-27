import { describe, expect, it } from 'vitest';
import type { Dish, Restaurant, Visit } from '../types';
import { dishesCsv, restaurantsCsv, restaurantsKml, toCsv, topDishes, visitsCsv } from './export';

const base = { createdAt: Date.UTC(2026, 0, 2), updatedAt: 0 };
const restaurants: Restaurant[] = [
  {
    ...base,
    id: 'r1',
    name: 'Luigi\'s, "Best" Pizza',
    status: 'visited',
    rating: 4.5,
    cuisine: 'Pizza',
    priceLevel: 2,
    tags: ['date night'],
    lat: 40.7,
    lng: -74,
    address: '1 Main St, Springfield, USA',
  },
  { ...base, id: 'r2', name: 'Sushi <Zen> & Co', status: 'wishlist', tags: [], notes: '=HYPERLINK("x")' },
];
const visits: Visit[] = [
  { ...base, id: 'v1', restaurantId: 'r1', date: '2026-03-01', rating: 4 },
  { ...base, id: 'v2', restaurantId: 'r1', date: '2026-05-10', rating: 5, companions: 'Sam' },
];
const dishes: Dish[] = [
  { ...base, id: 'd1', restaurantId: 'r1', visitId: 'v1', name: 'Margherita', rating: 4 },
  { ...base, id: 'd2', restaurantId: 'r1', visitId: 'v2', name: 'margherita ', rating: 5 },
  { ...base, id: 'd3', restaurantId: 'r1', visitId: 'v2', name: 'Tiramisu', rating: 3 },
  { ...base, id: 'd4', restaurantId: 'r1', name: 'Garlic knots' },
];
const data = { restaurants, visits, dishes };

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\r') continue;
    else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  return rows;
}

describe('toCsv', () => {
  it('quotes commas, quotes and newlines and neutralises formulas', () => {
    const csv = toCsv(['a', 'b', 'c', 'd'], [['x,y', 'say "hi"', 'line1\nline2', '=1+1']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(parseCsv(csv)[1]).toEqual(['x,y', 'say "hi"', 'line1\nline2', "'=1+1"]);
  });

  it('leaves negative numbers alone', () => {
    expect(parseCsv(toCsv(['n'], [[-74.5]]))[1]).toEqual(['-74.5']);
  });
});

describe('topDishes', () => {
  it('groups by name, averages ratings and sorts best first', () => {
    expect(topDishes(dishes)).toEqual([
      { name: 'Margherita', count: 2, rating: 4.5 },
      { name: 'Tiramisu', count: 1, rating: 3 },
      { name: 'Garlic knots', count: 1, rating: undefined },
    ]);
  });
});

describe('restaurantsCsv', () => {
  it('writes one row per restaurant with visit stats and top dishes', () => {
    const rows = parseCsv(restaurantsCsv(data));
    const header = rows[0];
    const luigi = Object.fromEntries(header.map((h, i) => [h, rows[1][i]]));
    expect(luigi.Name).toBe('Luigi\'s, "Best" Pizza');
    expect(luigi.List).toBe('Been there');
    expect(luigi['My rating']).toBe('4.5');
    expect(luigi.Price).toBe('$$');
    expect(luigi.Visits).toBe('2');
    expect(luigi['First visit']).toBe('2026-03-01');
    expect(luigi['Last visit']).toBe('2026-05-10');
    expect(luigi['Top dishes']).toBe('Margherita (4.5★); Tiramisu (3★); Garlic knots');
    expect(luigi.Longitude).toBe('-74');
    expect(luigi['Google Maps link']).toContain('https://www.google.com/maps/search/?api=1&query=');
    const zen = Object.fromEntries(header.map((h, i) => [h, rows[2][i]]));
    expect(zen.List).toBe('Want to go');
    expect(zen.Notes).toBe('\'=HYPERLINK("x")');
  });
});

describe('dishesCsv / visitsCsv', () => {
  it('lists dishes with their visit dates, newest first per restaurant', () => {
    const rows = parseCsv(dishesCsv(data));
    expect(rows[0]).toEqual(['Restaurant', 'Dish', 'Rating', 'Would order again', 'Price', 'Visit date', 'Notes']);
    expect(rows.slice(1).map((r) => r[5])).toEqual(['2026-05-10', '2026-05-10', '2026-03-01', '']);
  });

  it('lists visits newest first with their dishes', () => {
    const rows = parseCsv(visitsCsv(data));
    expect(rows[1][1]).toBe('2026-05-10');
    expect(rows[1][3]).toBe('Sam');
    expect(rows[1][5]).toBe('margherita (5★); Tiramisu (3★)');
  });
});

describe('restaurantsKml', () => {
  it('escapes XML, groups by list and skips places without coordinates', () => {
    const kml = restaurantsKml(data);
    expect(kml).toContain('<name>Luigi&apos;s, &quot;Best&quot; Pizza</name>');
    expect(kml).toContain('<coordinates>-74,40.7,0</coordinates>');
    expect(kml).toContain('<name>Been there</name>');
    // r2 has no location, so the "Want to go" folder is empty and omitted.
    expect(kml).not.toContain('Zen');
    expect(kml).not.toContain('<name>Want to go</name>');
  });
});
