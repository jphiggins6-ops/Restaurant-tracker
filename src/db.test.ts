import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TrackerDB, addRestaurant, deleteRestaurant, saveVisit } from './db';
import { createBackup, importBackup, parseBackup } from './lib/backup';

let db: TrackerDB;
let n = 0;
beforeEach(async () => {
  db = new TrackerDB(`test-${n++}`);
  await db.open();
});

const photo = (text: string) => ({
  blob: new Blob([text], { type: 'image/jpeg' }),
  thumb: new Blob([`t-${text}`], { type: 'image/jpeg' }),
  width: 10,
  height: 10,
});

describe('visits', () => {
  it('logging a visit moves a wishlist place to Been there and seeds its rating', async () => {
    const id = await addRestaurant({ name: 'Taqueria', status: 'wishlist' }, db);
    const visitId = await saveVisit(
      {
        restaurantId: id,
        date: '2026-11-01',
        rating: 4.5,
        dishes: [
          { name: 'Al pastor', rating: 5, newPhotos: [photo('dish')] },
          { name: '   ', rating: 2 },
        ],
        newPhotos: [photo('table')],
      },
      db,
    );
    const r = await db.restaurants.get(id);
    expect(r?.status).toBe('visited');
    expect(r?.rating).toBe(4.5);
    const dishes = await db.dishes.toArray();
    expect(dishes.map((d) => d.name)).toEqual(['Al pastor']);
    const photos = await db.photos.where('visitId').equals(visitId).toArray();
    expect(photos).toHaveLength(2);
    expect(photos.filter((p) => p.dishId === dishes[0].id)).toHaveLength(1);
  });

  it("doesn't overwrite an existing overall rating, and editing removes dropped dishes", async () => {
    const id = await addRestaurant({ name: 'Diner', status: 'visited', rating: 3 }, db);
    const visitId = await saveVisit(
      { restaurantId: id, date: '2026-11-01', rating: 5, dishes: [{ name: 'Pancakes' }, { name: 'Bacon' }], newPhotos: [] },
      db,
    );
    expect((await db.restaurants.get(id))?.rating).toBe(3);
    const pancakes = (await db.dishes.toArray()).find((d) => d.name === 'Pancakes')!;
    await saveVisit(
      { id: visitId, restaurantId: id, date: '2026-11-02', dishes: [{ id: pancakes.id, name: 'Pancakes', rating: 4 }], newPhotos: [] },
      db,
    );
    const dishes = await db.dishes.toArray();
    expect(dishes).toHaveLength(1);
    expect(dishes[0]).toMatchObject({ id: pancakes.id, rating: 4 });
    expect(await db.visits.count()).toBe(1);
  });

  it('deleting a restaurant deletes everything attached to it', async () => {
    const id = await addRestaurant({ name: 'Gone', status: 'visited' }, db);
    await saveVisit({ restaurantId: id, date: '2026-11-01', dishes: [{ name: 'Soup' }], newPhotos: [photo('x')] }, db);
    await deleteRestaurant(id, db);
    expect(await db.visits.count()).toBe(0);
    expect(await db.dishes.count()).toBe(0);
    expect(await db.photos.count()).toBe(0);
  });
});

describe('backup', () => {
  it('round-trips everything, including photo bytes, and merging twice adds no duplicates', async () => {
    const id = await addRestaurant({ name: 'Bistro', status: 'wishlist', tags: ['french'] }, db);
    await saveVisit(
      { restaurantId: id, date: '2026-10-10', dishes: [{ name: 'Steak frites', rating: 4 }], newPhotos: [photo('hello')] },
      db,
    );
    const json = JSON.stringify(await createBackup(true, db));

    const other = new TrackerDB(`test-${n++}`);
    const backup = parseBackup(json);
    await importBackup(backup, 'merge', other);
    await importBackup(backup, 'merge', other);
    expect(await other.restaurants.count()).toBe(1);
    expect(await other.dishes.count()).toBe(1);
    const [p] = await other.photos.toArray();
    expect(await p.blob.text()).toBe('hello');
    expect(await p.thumb!.text()).toBe('t-hello');
  });

  it('merge keeps the more recently edited copy', async () => {
    const id = await addRestaurant({ name: 'Old name', status: 'wishlist' }, db);
    const backup = parseBackup(JSON.stringify(await createBackup(false, db)));
    await db.restaurants.update(id, { name: 'New name', updatedAt: Date.now() + 1000 });
    await importBackup(backup, 'merge', db);
    expect((await db.restaurants.get(id))?.name).toBe('New name');
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('{"hello":1}')).toThrow(/not a Restaurant Tracker backup/);
    expect(() => parseBackup('nope')).toThrow(/not JSON/);
  });
});
