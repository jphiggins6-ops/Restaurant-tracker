import { ArrowLeft, Check, Loader2, PencilLine, Search, Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { addRestaurant } from '../db';
import { STATUS_LABEL, priceLabel } from '../lib/format';
import { distanceKm, type LatLng } from '../lib/geo';
import { hasGoogleKey, searchGoogle } from '../lib/google';
import { searchOsm } from '../lib/osm';
import { openRestaurant } from '../lib/router';
import { loadPref } from '../lib/settings';
import type { ListStatus, PlaceCandidate, Restaurant } from '../types';
import { Modal } from './Modal';
import { RestaurantForm, type RestaurantValues } from './RestaurantForm';
import { toast } from './Toast';

interface Props {
  defaultStatus: ListStatus;
  existing: Restaurant[];
  allTags: string[];
  here?: LatLng;
  onClose: () => void;
  onAdded: (id: string, status: ListStatus) => void;
  onOpenSettings: () => void;
}

function findExisting(c: PlaceCandidate, existing: Restaurant[]): Restaurant | undefined {
  return existing.find((r) => {
    if (c.googlePlaceId && r.googlePlaceId === c.googlePlaceId) return true;
    if (r.name.trim().toLowerCase() !== c.name.trim().toLowerCase()) return false;
    if (r.lat == null || c.lat == null || r.lng == null || c.lng == null) return true;
    return distanceKm({ lat: r.lat, lng: r.lng }, { lat: c.lat, lng: c.lng }) < 0.3;
  });
}

export function AddRestaurantDialog({ defaultStatus, existing, allTags, here, onClose, onAdded, onOpenSettings }: Props) {
  const google = hasGoogleKey();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceCandidate[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string>();
  const [picked, setPicked] = useState<Partial<RestaurantValues> | null>(null);

  const near =
    here ??
    (() => {
      const v = loadPref<{ lat: number; lng: number } | null>('mapView', null);
      return v ? { lat: v.lat, lng: v.lng } : undefined;
    })();

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setError(undefined);
    try {
      setResults(google ? await searchGoogle(q, near) : await searchOsm(q, near));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setResults(null);
    } finally {
      setSearching(false);
    }
  };

  const choose = (c: PlaceCandidate) => {
    setPicked({
      name: c.name,
      status: defaultStatus,
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      cuisine: c.cuisine,
      priceLevel: c.priceLevel,
      website: c.website,
      phone: c.phone,
      googlePlaceId: c.googlePlaceId,
      googleMapsUrl: c.googleMapsUrl,
      googleRating: c.googleRating,
      googleRatingCount: c.googleRatingCount,
      tags: [],
    });
  };

  const save = async (values: RestaurantValues) => {
    const id = await addRestaurant(values);
    toast(`Added ${values.name} to ${STATUS_LABEL[values.status]}`);
    onAdded(id, values.status);
  };

  if (picked) {
    return (
      <Modal title="Add restaurant" onClose={onClose} wide>
        <RestaurantForm
          initial={picked}
          allTags={allTags}
          submitLabel={(s) => `Add to ${STATUS_LABEL[s]}`}
          onSubmit={save}
          onCancel={onClose}
          header={
            <button type="button" className="link-btn" onClick={() => setPicked(null)}>
              <ArrowLeft size={16} /> Back to search
            </button>
          }
        />
      </Modal>
    );
  }

  return (
    <Modal title="Add restaurant" onClose={onClose} wide>
      <form className="search-form" onSubmit={search}>
        <div className="search-input">
          <Search size={18} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={google ? 'Search Google Maps, e.g. "tacos near me" or a name' : 'Restaurant name and city'}
            autoFocus
            enterKeyHint="search"
            aria-label="Search for a restaurant"
          />
        </div>
        <button type="submit" className="btn primary" disabled={searching || !query.trim()}>
          {searching ? <Loader2 size={18} className="spin" /> : 'Search'}
        </button>
      </form>
      <p className="muted small search-source">
        {google ? (
          'Searching Google Maps. Photos, ratings and details come from Google.'
        ) : (
          <>
            Searching OpenStreetMap (free). For Google photos and better results,{' '}
            <button type="button" className="link-btn inline" onClick={onOpenSettings}>
              add a Google API key
            </button>
            .
          </>
        )}
      </p>

      {error && <p className="error-text">{error}</p>}

      {results && results.length === 0 && <p className="empty-text">No matches. Try adding the city, or add it manually.</p>}

      {results && results.length > 0 && (
        <ul className="result-list">
          {results.map((c, i) => {
            const dup = findExisting(c, existing);
            return (
              <li key={c.googlePlaceId ?? `${c.name}-${i}`}>
                <button
                  type="button"
                  className="result"
                  onClick={() => {
                    if (dup) {
                      onClose();
                      openRestaurant(dup.id);
                    } else choose(c);
                  }}
                >
                  {c.previewPhotoUrl ? (
                    <img className="result-thumb" src={c.previewPhotoUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="result-thumb placeholder" aria-hidden />
                  )}
                  <span className="result-body">
                    <strong>{c.name}</strong>
                    <span className="muted small">{c.address}</span>
                    <span className="small result-meta">
                      {c.googleRating != null && (
                        <span>
                          <Star size={12} className="inline-star" /> {c.googleRating}
                          {c.googleRatingCount ? ` (${c.googleRatingCount.toLocaleString()})` : ''}
                        </span>
                      )}
                      {[c.cuisine, priceLabel(c.priceLevel)].filter(Boolean).join(' · ')}
                    </span>
                    {dup && (
                      <span className="small saved-flag">
                        <Check size={12} /> Already in {STATUS_LABEL[dup.status]}. Tap to open
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        className="btn ghost full manual-btn"
        onClick={() => setPicked({ name: query.trim(), status: defaultStatus, tags: [] })}
      >
        <PencilLine size={18} /> Add manually instead
      </button>
    </Modal>
  );
}
