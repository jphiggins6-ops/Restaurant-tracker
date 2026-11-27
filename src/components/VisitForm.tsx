import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { db, saveVisit, todayISO, type PhotoDraft } from '../db';
import type { Dish, Photo, Restaurant, Visit } from '../types';
import { Modal } from './Modal';
import { DraftThumb, OwnPhotoImg, PhotoPickerButton } from './Photos';
import { StarRating } from './StarRating';
import { toast } from './Toast';

interface DishRow {
  key: number;
  id?: string;
  name: string;
  rating?: number;
  price: string;
  notes: string;
  orderAgain?: boolean;
  newPhotos: PhotoDraft[];
  open: boolean;
}

let rowKey = 1;
const emptyDish = (): DishRow => ({ key: rowKey++, name: '', price: '', notes: '', newPhotos: [], open: false });
const fromDish = (d: Dish): DishRow => ({
  key: rowKey++,
  id: d.id,
  name: d.name,
  rating: d.rating,
  price: d.price ?? '',
  notes: d.notes ?? '',
  orderAgain: d.orderAgain,
  newPhotos: [],
  open: !!(d.notes || d.price),
});

interface Props {
  restaurant: Restaurant;
  visit?: Visit;
  dishSuggestions: string[];
  onClose: () => void;
}

export function VisitForm({ restaurant, visit, dishSuggestions, onClose }: Props) {
  const [date, setDate] = useState(visit?.date ?? todayISO());
  const [rating, setRating] = useState(visit?.rating);
  const [companions, setCompanions] = useState(visit?.companions ?? '');
  const [occasion, setOccasion] = useState(visit?.occasion ?? '');
  const [notes, setNotes] = useState(visit?.notes ?? '');
  const [dishes, setDishes] = useState<DishRow[]>(() => (visit ? [] : [emptyDish()]));
  const [newPhotos, setNewPhotos] = useState<PhotoDraft[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<Photo[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visit) return;
    let cancelled = false;
    Promise.all([
      db.dishes.where('visitId').equals(visit.id).sortBy('createdAt'),
      db.photos.where('visitId').equals(visit.id).sortBy('createdAt'),
    ]).then(([ds, ps]) => {
      if (cancelled) return;
      setDishes(ds.length ? ds.map(fromDish) : [emptyDish()]);
      setExistingPhotos(ps);
    });
    return () => {
      cancelled = true;
    };
  }, [visit]);

  const updateDish = (key: number, changes: Partial<DishRow>) =>
    setDishes((list) => list.map((d) => (d.key === key ? { ...d, ...changes } : d)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveVisit({
        id: visit?.id,
        restaurantId: restaurant.id,
        date,
        rating,
        companions,
        occasion,
        notes,
        dishes: dishes.map(({ id, name, rating, price, notes, orderAgain, newPhotos }) => ({
          id,
          name,
          rating,
          price,
          notes,
          orderAgain,
          newPhotos,
        })),
        newPhotos,
        removedPhotoIds: removed,
      });
      toast(
        visit
          ? 'Visit updated'
          : restaurant.status === 'wishlist'
            ? `Visit logged. ${restaurant.name} moved to Been there`
            : 'Visit logged',
      );
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save the visit.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const keptExisting = existingPhotos.filter((p) => !removed.includes(p.id));

  return (
    <Modal
      title={visit ? 'Edit visit' : `Log a visit to ${restaurant.name}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="visit-form" className="btn primary" disabled={saving || !date}>
            {visit ? 'Save changes' : 'Save visit'}
          </button>
        </>
      }
    >
      <form id="visit-form" className="form" onSubmit={submit}>
        <div className="field-row">
          <label className="field">
            <span>Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} max={todayISO()} required />
          </label>
          <div className="field">
            <span>Rating for this visit</span>
            <StarRating value={rating} onChange={setRating} size={30} label="Visit rating" showValue />
          </div>
        </div>

        <div className="field-row">
          <label className="field">
            <span>With</span>
            <input value={companions} onChange={(e) => setCompanions(e.target.value)} placeholder="Who you went with" />
          </label>
          <label className="field">
            <span>Occasion</span>
            <input value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="Birthday, date night…" />
          </label>
        </div>

        <fieldset className="dish-editor">
          <legend>Dishes</legend>
          <datalist id="dish-suggestions">
            {dishSuggestions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          {dishes.map((d, i) => (
            <div key={d.key} className="dish-row">
              <div className="dish-row-main">
                <input
                  value={d.name}
                  onChange={(e) => updateDish(d.key, { name: e.target.value })}
                  placeholder={i === 0 ? 'What did you order?' : 'Another dish'}
                  aria-label="Dish name"
                  list="dish-suggestions"
                />
                <StarRating
                  value={d.rating}
                  onChange={(v) => updateDish(d.key, { rating: v })}
                  size={24}
                  label={`Rating for ${d.name || 'dish'}`}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => updateDish(d.key, { open: !d.open })}
                  aria-label={d.open ? 'Hide dish details' : 'Add dish details'}
                  aria-expanded={d.open}
                  title="Notes, price, photo"
                >
                  {d.open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDishes((list) => (list.length > 1 ? list.filter((x) => x.key !== d.key) : [emptyDish()]))}
                  aria-label="Remove dish"
                >
                  <Trash2 size={18} />
                </button>
              </div>
              {d.open && (
                <div className="dish-row-details">
                  <div className="field-row">
                    <input
                      value={d.notes}
                      onChange={(e) => updateDish(d.key, { notes: e.target.value })}
                      placeholder="Notes (too salty, perfect crust…)"
                      aria-label="Dish notes"
                    />
                    <input
                      value={d.price}
                      onChange={(e) => updateDish(d.key, { price: e.target.value })}
                      placeholder="Price"
                      aria-label="Dish price"
                      className="price-input"
                    />
                  </div>
                  <div className="dish-row-extras">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!d.orderAgain}
                        onChange={(e) => updateDish(d.key, { orderAgain: e.target.checked })}
                      />
                      Would order again
                    </label>
                    <PhotoPickerButton
                      label="Dish photo"
                      className="btn small"
                      onPicked={(p) => updateDish(d.key, { newPhotos: [...d.newPhotos, ...p] })}
                    />
                  </div>
                  {d.newPhotos.length > 0 && (
                    <div className="thumb-row">
                      {d.newPhotos.map((p, pi) => (
                        <DraftThumb
                          key={pi}
                          draft={p}
                          onRemove={() => updateDish(d.key, { newPhotos: d.newPhotos.filter((_, j) => j !== pi) })}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          <button type="button" className="btn small ghost" onClick={() => setDishes((list) => [...list, emptyDish()])}>
            <Plus size={16} /> Add dish
          </button>
        </fieldset>

        <div className="field">
          <span>Photos</span>
          <div className="thumb-row">
            {keptExisting.map((p) => (
              <div key={p.id} className="thumb">
                <OwnPhotoImg photo={p} />
                <button type="button" className="thumb-remove" onClick={() => setRemoved((r) => [...r, p.id])} aria-label="Remove photo">
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            {newPhotos.map((p, i) => (
              <DraftThumb key={`n${i}`} draft={p} onRemove={() => setNewPhotos((list) => list.filter((_, j) => j !== i))} />
            ))}
            <PhotoPickerButton className="thumb add" compact onPicked={(p) => setNewPhotos((list) => [...list, ...p])} />
          </div>
        </div>

        <label className="field">
          <span>Notes</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Service, vibe, what to try next time…" />
        </label>
      </form>
    </Modal>
  );
}
