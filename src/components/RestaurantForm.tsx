import { Loader2, MapPinned } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { STATUS_LABEL, parseTags } from '../lib/format';
import type { LatLng } from '../lib/geo';
import { hasGoogleKey, searchGoogle } from '../lib/google';
import { searchOsm } from '../lib/osm';
import type { ListStatus, Restaurant } from '../types';
import { LocationPicker } from './MapView';
import { StarRating } from './StarRating';
import { toast } from './Toast';

export type RestaurantValues = Omit<Restaurant, 'id' | 'createdAt' | 'updatedAt'>;

interface Props {
  initial: Partial<RestaurantValues>;
  allTags: string[];
  submitLabel: string | ((status: ListStatus) => string);
  onSubmit: (values: RestaurantValues) => void | Promise<void>;
  onCancel: () => void;
  /** Rendered above the fields, e.g. a "back to search" link. */
  header?: ReactNode;
}

export function RestaurantForm({ initial, allTags, submitLabel, onSubmit, onCancel, header }: Props) {
  const [name, setName] = useState(initial.name ?? '');
  const [status, setStatus] = useState<ListStatus>(initial.status ?? 'wishlist');
  const [rating, setRating] = useState(initial.rating);
  const [cuisine, setCuisine] = useState(initial.cuisine ?? '');
  const [priceLevel, setPriceLevel] = useState(initial.priceLevel);
  const [address, setAddress] = useState(initial.address ?? '');
  const [loc, setLoc] = useState<LatLng | undefined>(
    initial.lat != null && initial.lng != null ? { lat: initial.lat, lng: initial.lng } : undefined,
  );
  const [website, setWebsite] = useState(initial.website ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [tags, setTags] = useState((initial.tags ?? []).join(', '));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [geocoding, setGeocoding] = useState(false);
  const [saving, setSaving] = useState(false);

  const currentTags = parseTags(tags).map((t) => t.toLowerCase());
  const suggestions = allTags.filter((t) => !currentTags.includes(t.toLowerCase())).slice(0, 8);

  const findOnMap = async () => {
    const q = [name, address].filter(Boolean).join(', ');
    if (!q) return;
    setGeocoding(true);
    try {
      const results = hasGoogleKey() ? await searchGoogle(q) : await searchOsm(address || q);
      const hit = results.find((r) => r.lat != null && r.lng != null);
      if (hit) {
        setLoc({ lat: hit.lat!, lng: hit.lng! });
        if (!address && hit.address) setAddress(hit.address);
      } else toast("Couldn't find that address. Tap the map to place the pin instead.", 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Search failed.', 'error');
    } finally {
      setGeocoding(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      let site = website.trim();
      if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
      await onSubmit({
        ...initial,
        name: name.trim(),
        status,
        rating,
        cuisine: cuisine.trim() || undefined,
        priceLevel,
        address: address.trim() || undefined,
        lat: loc?.lat,
        lng: loc?.lng,
        website: site || undefined,
        phone: phone.trim() || undefined,
        tags: parseTags(tags),
        notes: notes.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="form" id="restaurant-form">
      {header}
      <label className="field">
        <span>Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus={!initial.name}
          placeholder="e.g. Luigi's Trattoria"
        />
      </label>

      <div className="field">
        <span>List</span>
        <div className="segmented" role="radiogroup" aria-label="List">
          {(['wishlist', 'visited'] as ListStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              className={status === s ? 'active' : ''}
              onClick={() => setStatus(s)}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {status === 'visited' && (
        <div className="field">
          <span>My rating</span>
          <StarRating value={rating} onChange={setRating} size={30} label="My rating" showValue />
        </div>
      )}

      <div className="field-row">
        <label className="field">
          <span>Cuisine</span>
          <input value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Italian, Sushi, Tacos…" />
        </label>
        <div className="field">
          <span>Price</span>
          <div className="segmented" role="radiogroup" aria-label="Price">
            {[1, 2, 3, 4].map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={priceLevel === p}
                className={priceLevel === p ? 'active' : ''}
                onClick={() => setPriceLevel(priceLevel === p ? undefined : p)}
              >
                {'$'.repeat(p)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="field">
        <span>Address</span>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, city" autoComplete="street-address" />
      </label>

      <div className="field">
        <div className="field-label-row">
          <span>Location {loc ? '' : <em className="muted">(tap the map to drop a pin)</em>}</span>
          <button type="button" className="btn small" onClick={findOnMap} disabled={geocoding || (!address && !name)}>
            {geocoding ? <Loader2 size={14} className="spin" /> : <MapPinned size={14} />} Find address
          </button>
        </div>
        <LocationPicker value={loc} onChange={setLoc} />
      </div>

      <div className="field-row">
        <label className="field">
          <span>Website</span>
          <input value={website} onChange={(e) => setWebsite(e.target.value)} inputMode="url" placeholder="example.com" />
        </label>
        <label className="field">
          <span>Phone</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" />
        </label>
      </div>

      <label className="field">
        <span>Tags</span>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="date night, brunch, patio (comma separated)" />
      </label>
      {suggestions.length > 0 && (
        <div className="chip-row">
          {suggestions.map((t) => (
            <button key={t} type="button" className="chip button" onClick={() => setTags(parseTags(`${tags},${t}`).join(', '))}>
              + {t}
            </button>
          ))}
        </div>
      )}

      <label className="field">
        <span>Notes</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Who recommended it, what to order, reservations…"
        />
      </label>

      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={!name.trim() || saving}>
          {typeof submitLabel === 'function' ? submitLabel(status) : submitLabel}
        </button>
      </div>
    </form>
  );
}
