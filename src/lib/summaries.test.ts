import { describe, expect, it } from 'vitest';
import type { Dish, Restaurant, Visit } from '../types';
import { applyFilters, facets, sortSummaries, summarize } from './summaries';

const r = (id: string, extra: Partial<Restaurant>): Restaurant => ({
  id,
  name: id,
  status: 'wishlist',
  tags: [],
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
const restaurants = [
  r('Alpha', { status: 'visited', rating: 3, cuisine: 'Thai', createdAt: 1, lat: 0, lng: 0.1 }),
  r('bravo', { status: 'visited', rating: 5, cuisine: 'Pizza', tags: ['Patio'], createdAt: 2, lat: 0, lng: 0.01 }),
  r('Charlie', { status: 'wishlist', cuisine: 'pizza', createdAt: 3 }),
];
const visits: Visit[] = [
  { id: 'v1', restaurantId: 'Alpha', date: '2026-01-01', createdAt: 0, updatedAt: 0 },
  { id: 'v2', restaurantId: 'Alpha', date: '2026-02-01', createdAt: 0, updatedAt: 0 },
  { id: 'v3', restaurantId: 'bravo', date: '2026-03-01', createdAt: 0, updatedAt: 0 },
];
const dishes: Dish[] = [{ id: 'd1', restaurantId: 'Alpha', name: 'Pad See Ew', createdAt: 0, updatedAt: 0 }];
const items = summarize(restaurants, visits, dishes, { lat: 0, lng: 0 });
const names = (list: typeof items) => list.map((s) => s.r.name);

describe('summaries', () => {
  it('counts visits and finds the latest', () => {
    expect(items[0].visitCount).toBe(2);
    expect(items[0].lastVisit).toBe('2026-02-01');
    expect(items[2].visitCount).toBe(0);
  });

  it('filters by list, text (including dish names), facet and rating', () => {
    expect(names(applyFilters(items, { status: 'visited', query: '' }))).toEqual(['Alpha', 'bravo']);
    expect(names(applyFilters(items, { status: 'all', query: 'see ew' }))).toEqual(['Alpha']);
    expect(names(applyFilters(items, { status: 'all', query: '', facet: 'c:pizza' }))).toEqual(['bravo', 'Charlie']);
    expect(names(applyFilters(items, { status: 'all', query: '', facet: 't:patio' }))).toEqual(['bravo']);
    expect(names(applyFilters(items, { status: 'all', query: '', minRating: 4 }))).toEqual(['bravo']);
  });

  it('sorts', () => {
    expect(names(sortSummaries(items, 'recent'))).toEqual(['Charlie', 'bravo', 'Alpha']);
    expect(names(sortSummaries(items, 'name'))).toEqual(['Alpha', 'bravo', 'Charlie']);
    expect(names(sortSummaries(items, 'rating'))).toEqual(['bravo', 'Alpha', 'Charlie']);
    expect(names(sortSummaries(items, 'lastVisit'))).toEqual(['bravo', 'Alpha', 'Charlie']);
    expect(names(sortSummaries(items, 'visits'))).toEqual(['Alpha', 'bravo', 'Charlie']);
    expect(names(sortSummaries(items, 'distance'))).toEqual(['bravo', 'Alpha', 'Charlie']);
  });

  it('merges cuisine facets case-insensitively', () => {
    expect(facets(restaurants)[0]).toEqual({ key: 'c:pizza', label: 'Pizza', count: 2 });
  });
});
