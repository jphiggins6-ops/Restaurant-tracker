import { useState, type FormEvent } from 'react';
import { deleteDish, saveDish, type PhotoDraft } from '../db';
import { formatDate } from '../lib/format';
import type { Dish, Visit } from '../types';
import { Modal } from './Modal';
import { DraftThumb, PhotoPickerButton } from './Photos';
import { StarRating } from './StarRating';
import { toast } from './Toast';

interface Props {
  restaurantId: string;
  dish?: Dish;
  /** Pre-fill the name (e.g. "rate again" from the dish summary). */
  initialName?: string;
  visits: Visit[];
  dishSuggestions: string[];
  onClose: () => void;
}

export function DishForm({ restaurantId, dish, initialName, visits, dishSuggestions, onClose }: Props) {
  const [name, setName] = useState(dish?.name ?? initialName ?? '');
  const [rating, setRating] = useState(dish?.rating);
  const [price, setPrice] = useState(dish?.price ?? '');
  const [notes, setNotes] = useState(dish?.notes ?? '');
  const [orderAgain, setOrderAgain] = useState(dish?.orderAgain);
  const [visitId, setVisitId] = useState(dish ? (dish.visitId ?? '') : (visits[0]?.id ?? ''));
  const [newPhotos, setNewPhotos] = useState<PhotoDraft[]>([]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveDish({ id: dish?.id, restaurantId, visitId: visitId || undefined, name, rating, price, notes, orderAgain, newPhotos });
    toast(dish ? 'Dish updated' : 'Dish added');
    onClose();
  };

  return (
    <Modal
      title={dish ? 'Edit dish' : 'Rate a dish'}
      onClose={onClose}
      footer={
        <>
          {dish && (
            <button
              type="button"
              className="btn danger-ghost"
              onClick={async () => {
                if (!confirm(`Delete "${dish.name}"?`)) return;
                await deleteDish(dish.id);
                toast('Dish deleted');
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="dish-form" className="btn primary" disabled={!name.trim()}>
            Save
          </button>
        </>
      }
    >
      <form id="dish-form" className="form" onSubmit={submit}>
        <label className="field">
          <span>Dish</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus={!name}
            list="dish-form-suggestions"
            placeholder="e.g. Cacio e pepe"
          />
          <datalist id="dish-form-suggestions">
            {dishSuggestions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>
        <div className="field">
          <span>Rating</span>
          <StarRating value={rating} onChange={setRating} size={32} label="Dish rating" showValue />
        </div>
        <div className="field-row">
          <label className="field">
            <span>Visit</span>
            <select value={visitId} onChange={(e) => setVisitId(e.target.value)}>
              <option value="">Not linked to a visit</option>
              {visits.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatDate(v.date)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Price</span>
            <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$18" />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={!!orderAgain} onChange={(e) => setOrderAgain(e.target.checked)} />
          Would order again
        </label>
        <label className="field">
          <span>Notes</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </label>
        <div className="field">
          <span>Photos</span>
          <div className="thumb-row">
            {newPhotos.map((p, i) => (
              <DraftThumb key={i} draft={p} onRemove={() => setNewPhotos((l) => l.filter((_, j) => j !== i))} />
            ))}
            <PhotoPickerButton className="thumb add" compact onPicked={(p) => setNewPhotos((l) => [...l, ...p])} />
          </div>
        </div>
      </form>
    </Modal>
  );
}
