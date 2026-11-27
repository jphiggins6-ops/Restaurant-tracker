import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, CalendarPlus, ExternalLink, Globe, MapPin, Navigation, Pencil, Phone, Plus, Repeat, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addPhotos, db, deletePhoto, deleteRestaurant, deleteVisit, updateRestaurant } from '../db';
import { useGooglePhotos } from '../hooks/useGooglePhotos';
import { STATUS_LABEL, directionsLink, formatDate, googleMapsLink, priceLabel } from '../lib/format';
import { goHome } from '../lib/router';
import type { Dish, ListStatus, Photo, Restaurant, Visit } from '../types';
import { DishForm } from './DishForm';
import { MiniMap } from './MapView';
import { Modal } from './Modal';
import { GoogleAttribution, Lightbox, OwnPhotoImg, PhotoPickerButton, type LightboxItem } from './Photos';
import { RestaurantForm } from './RestaurantForm';
import { StarRating } from './StarRating';
import { toast } from './Toast';
import { VisitForm } from './VisitForm';

interface Props {
  id: string;
  allTags: string[];
}

interface DishGroup {
  name: string;
  entries: Dish[];
  avg?: number;
  orderAgain: boolean;
}

function groupDishes(dishes: Dish[], visitDate: Map<string, string>): DishGroup[] {
  const groups = new Map<string, DishGroup>();
  for (const d of dishes) {
    const key = d.name.trim().toLowerCase();
    const g = groups.get(key) ?? { name: d.name, entries: [], orderAgain: false };
    g.entries.push(d);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    g.entries.sort(
      (a, b) => (visitDate.get(b.visitId ?? '') ?? '').localeCompare(visitDate.get(a.visitId ?? '') ?? '') || b.createdAt - a.createdAt,
    );
    const rated = g.entries.filter((e) => e.rating != null);
    g.avg = rated.length ? rated.reduce((s, e) => s + e.rating!, 0) / rated.length : undefined;
    g.orderAgain = g.entries[0].orderAgain ?? false;
    g.name = g.entries[0].name;
  }
  return [...groups.values()].sort(
    (a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.entries.length - a.entries.length || a.name.localeCompare(b.name),
  );
}

export function RestaurantDetail({ id, allTags }: Props) {
  const restaurant = useLiveQuery(() => db.restaurants.get(id).then((r) => r ?? null), [id]);
  const visits = useLiveQuery(() => db.visits.where('restaurantId').equals(id).toArray(), [id]) ?? [];
  const dishes = useLiveQuery(() => db.dishes.where('restaurantId').equals(id).toArray(), [id]) ?? [];
  const photos = useLiveQuery(() => db.photos.where('restaurantId').equals(id).sortBy('createdAt'), [id]) ?? [];
  const google = useGooglePhotos(restaurant?.googlePlaceId);

  const [editing, setEditing] = useState(false);
  const [visitForm, setVisitForm] = useState<{ visit?: Visit } | null>(null);
  const [dishForm, setDishForm] = useState<{ dish?: Dish; name?: string } | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);

  const sortedVisits = useMemo(() => [...visits].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), [visits]);
  const visitDate = useMemo(() => new Map(visits.map((v) => [v.id, v.date])), [visits]);
  const dishGroups = useMemo(() => groupDishes(dishes, visitDate), [dishes, visitDate]);
  const dishNames = useMemo(() => dishGroups.map((g) => g.name), [dishGroups]);

  // Your photos (cover first, then newest) followed by Google's.
  const ownPhotos = useMemo(() => {
    const list = [...photos].reverse();
    const cover = restaurant?.coverPhotoId ? list.findIndex((p) => p.id === restaurant.coverPhotoId) : -1;
    if (cover > 0) list.unshift(...list.splice(cover, 1));
    return list;
  }, [photos, restaurant?.coverPhotoId]);
  const gallery: LightboxItem[] = useMemo(
    () => [
      ...ownPhotos.map((p) => ({ kind: 'own' as const, photo: p })),
      ...google.photos.map((p) => ({ kind: 'google' as const, photo: p })),
    ],
    [ownPhotos, google.photos],
  );

  // Show the start of the photo strip whenever photos are added or loaded.
  const galleryRef = useRef<HTMLDivElement>(null);
  const galleryKey = gallery.map((g) => (g.kind === 'own' ? g.photo.id : g.photo.url)).join('|');
  useEffect(() => {
    galleryRef.current?.scrollTo({ left: 0 });
  }, [galleryKey]);

  if (restaurant === undefined) return <div className="page-loading" />;
  if (restaurant === null) {
    return (
      <div className="detail">
        <div className="detail-topbar">
          <button type="button" className="icon-btn" onClick={goHome} aria-label="Back">
            <ArrowLeft size={22} />
          </button>
        </div>
        <p className="empty-text">This restaurant was deleted.</p>
      </div>
    );
  }

  const r: Restaurant = restaurant;
  const photosForVisit = (visitId: string) => photos.filter((p) => p.visitId === visitId);
  const openOwnPhoto = (p: Photo) => setLightbox(gallery.findIndex((g) => g.kind === 'own' && g.photo.id === p.id));

  const setStatus = async (status: ListStatus) => {
    await updateRestaurant(r.id, { status });
    toast(`Moved to ${STATUS_LABEL[status]}`);
  };

  const remove = async () => {
    if (!confirm(`Delete ${r.name}? This also deletes its visits, dishes and photos.`)) return;
    await deleteRestaurant(r.id);
    toast(`Deleted ${r.name}`);
    goHome();
  };

  return (
    <div className="detail">
      <div className="detail-topbar">
        <button type="button" className="icon-btn" onClick={goHome} aria-label="Back to list">
          <ArrowLeft size={22} />
        </button>
        <span className="detail-topbar-title">{r.name}</span>
        <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label="Edit restaurant" title="Edit">
          <Pencil size={20} />
        </button>
        <button type="button" className="icon-btn" onClick={remove} aria-label="Delete restaurant" title="Delete">
          <Trash2 size={20} />
        </button>
      </div>

      <div className="gallery" aria-label="Photos" ref={galleryRef}>
        {gallery.map((item, i) => (
          <button key={item.kind === 'own' ? item.photo.id : `g${i}`} type="button" className="gallery-item" onClick={() => setLightbox(i)}>
            {item.kind === 'own' ? <OwnPhotoImg photo={item.photo} /> : <img src={item.photo.url} alt="" loading="lazy" />}
            {item.kind === 'google' && <span className="gallery-source">Google</span>}
          </button>
        ))}
        <PhotoPickerButton
          className={`gallery-item add${gallery.length === 0 ? ' only' : ''}`}
          label="Add your photos"
          onPicked={async (p) => {
            await addPhotos(r.id, p);
            toast(`Added ${p.length} photo${p.length > 1 ? 's' : ''}`);
          }}
        />
      </div>
      {google.loading && <p className="muted small gallery-note">Loading Google photos…</p>}
      {google.error && <p className="error-text small gallery-note">{google.error}</p>}
      {google.photos[0] && <GoogleAttribution photo={google.photos[0]} />}

      <section className="detail-head">
        <h1>{r.name}</h1>
        <p className="detail-meta">
          {[r.cuisine, priceLabel(r.priceLevel)].filter(Boolean).join(' · ')}
          {r.googleRating != null && (
            <span className="muted">
              {r.cuisine || r.priceLevel ? ' · ' : ''}Google {r.googleRating}★
              {r.googleRatingCount ? ` (${r.googleRatingCount.toLocaleString()})` : ''}
            </span>
          )}
        </p>
        {r.address && (
          <a className="detail-address" href={googleMapsLink(r)} target="_blank" rel="noreferrer">
            <MapPin size={16} /> {r.address}
          </a>
        )}
        <div className="action-row">
          <a className="btn small" href={directionsLink(r)} target="_blank" rel="noreferrer">
            <Navigation size={16} /> Directions
          </a>
          <a className="btn small" href={googleMapsLink(r)} target="_blank" rel="noreferrer">
            <ExternalLink size={16} /> Google Maps
          </a>
          {r.website && (
            <a className="btn small" href={r.website} target="_blank" rel="noreferrer">
              <Globe size={16} /> Website
            </a>
          )}
          {r.phone && (
            <a className="btn small" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>
              <Phone size={16} /> Call
            </a>
          )}
        </div>
      </section>

      <section className="detail-card">
        <div className="segmented full" role="radiogroup" aria-label="List">
          {(['wishlist', 'visited'] as ListStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={r.status === s}
              className={r.status === s ? `active ${s}` : ''}
              onClick={() => setStatus(s)}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="rating-block">
          <span className="label">My rating</span>
          <StarRating
            value={r.rating}
            onChange={(v) => updateRestaurant(r.id, { rating: v })}
            size={34}
            label="My overall rating"
            showValue
          />
        </div>
        {r.tags.length > 0 && (
          <div className="chip-row">
            {r.tags.map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
          </div>
        )}
        {r.notes && <p className="notes">{r.notes}</p>}
        <button type="button" className="btn primary full big" onClick={() => setVisitForm({})}>
          <CalendarPlus size={20} /> {r.status === 'wishlist' ? 'We went! Log a visit' : 'Log a visit'}
        </button>
      </section>

      <section className="detail-section">
        <div className="section-head">
          <h2>Dishes {dishGroups.length > 0 && <span className="count">{dishGroups.length}</span>}</h2>
          <button type="button" className="btn small" onClick={() => setDishForm({})}>
            <Plus size={16} /> Rate a dish
          </button>
        </div>
        {dishGroups.length === 0 ? (
          <p className="empty-text small">No dishes yet. Rate what you ordered when you log a visit.</p>
        ) : (
          <ul className="dish-list">
            {dishGroups.map((g) => (
              <li key={g.name.toLowerCase()}>
                {g.entries.length === 1 ? (
                  <DishEntry
                    dish={g.entries[0]}
                    date={visitDate.get(g.entries[0].visitId ?? '')}
                    onEdit={() => setDishForm({ dish: g.entries[0] })}
                  />
                ) : (
                  <details className="dish-group">
                    <summary>
                      <span className="dish-name">
                        {g.name}
                        {g.orderAgain && <Repeat size={14} className="order-again" aria-label="Would order again" />}
                      </span>
                      <span className="dish-right">
                        <StarRating value={g.avg} size={16} showValue />
                        <span className="muted small">×{g.entries.length}</span>
                      </span>
                    </summary>
                    {g.entries.map((d) => (
                      <DishEntry key={d.id} dish={d} date={visitDate.get(d.visitId ?? '')} onEdit={() => setDishForm({ dish: d })} nested />
                    ))}
                    <button type="button" className="link-btn small" onClick={() => setDishForm({ name: g.name })}>
                      <Plus size={14} /> Rate it again
                    </button>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="detail-section">
        <div className="section-head">
          <h2>Visits {visits.length > 0 && <span className="count">{visits.length}</span>}</h2>
        </div>
        {sortedVisits.length === 0 ? (
          <p className="empty-text small">{r.status === 'wishlist' ? "You haven't been yet." : 'No visits logged yet.'}</p>
        ) : (
          <ul className="visit-list">
            {sortedVisits.map((v) => {
              const vDishes = dishes.filter((d) => d.visitId === v.id);
              const vPhotos = photosForVisit(v.id);
              return (
                <li key={v.id} className="visit-card">
                  <div className="visit-head">
                    <div>
                      <strong>{formatDate(v.date)}</strong>
                      {v.occasion && <span className="muted"> · {v.occasion}</span>}
                    </div>
                    {v.rating != null && <StarRating value={v.rating} size={16} showValue />}
                  </div>
                  {v.companions && (
                    <p className="muted small visit-with">
                      <Users size={14} /> {v.companions}
                    </p>
                  )}
                  {vDishes.length > 0 && (
                    <ul className="visit-dishes">
                      {vDishes.map((d) => (
                        <li key={d.id}>
                          <span>{d.name}</span>
                          {d.rating != null && <StarRating value={d.rating} size={13} />}
                        </li>
                      ))}
                    </ul>
                  )}
                  {v.notes && <p className="notes small">{v.notes}</p>}
                  {vPhotos.length > 0 && (
                    <div className="thumb-row">
                      {vPhotos.map((p) => (
                        <button key={p.id} type="button" className="thumb" onClick={() => openOwnPhoto(p)} aria-label="View photo">
                          <OwnPhotoImg photo={p} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="visit-actions">
                    <button type="button" className="link-btn small" onClick={() => setVisitForm({ visit: v })}>
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      className="link-btn small danger"
                      onClick={async () => {
                        if (!confirm(`Delete the visit on ${formatDate(v.date)}? Its dishes and photos will be deleted too.`)) return;
                        await deleteVisit(v.id);
                        toast('Visit deleted');
                      }}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {photos.length > 0 && (
        <section className="detail-section">
          <div className="section-head">
            <h2>
              My photos <span className="count">{photos.length}</span>
            </h2>
            <PhotoPickerButton
              className="btn small"
              label="Add"
              onPicked={async (p) => {
                await addPhotos(r.id, p);
                toast(`Added ${p.length} photo${p.length > 1 ? 's' : ''}`);
              }}
            />
          </div>
          <div className="photo-grid">
            {ownPhotos.map((p) => (
              <button key={p.id} type="button" className="photo-grid-item" onClick={() => openOwnPhoto(p)} aria-label="View photo">
                <OwnPhotoImg photo={p} />
              </button>
            ))}
          </div>
        </section>
      )}

      {r.lat != null && r.lng != null && (
        <section className="detail-section">
          <MiniMap lat={r.lat} lng={r.lng} status={r.status} />
        </section>
      )}

      <p className="muted small detail-footer">
        Added {new Date(r.createdAt).toLocaleDateString()}
        {r.googlePlaceId && ' · Place details from Google'}
      </p>

      {editing && (
        <Modal title="Edit restaurant" onClose={() => setEditing(false)} wide>
          <RestaurantForm
            initial={r}
            allTags={allTags}
            submitLabel="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              await updateRestaurant(r.id, values);
              toast('Saved');
              setEditing(false);
            }}
          />
        </Modal>
      )}
      {visitForm && <VisitForm restaurant={r} visit={visitForm.visit} dishSuggestions={dishNames} onClose={() => setVisitForm(null)} />}
      {dishForm && (
        <DishForm
          restaurantId={r.id}
          dish={dishForm.dish}
          initialName={dishForm.name}
          visits={sortedVisits}
          dishSuggestions={dishNames}
          onClose={() => setDishForm(null)}
        />
      )}
      {lightbox != null && lightbox >= 0 && gallery.length > 0 && (
        <Lightbox
          items={gallery}
          index={lightbox}
          onClose={() => setLightbox(null)}
          coverPhotoId={r.coverPhotoId}
          onSetCover={async (p) => {
            await updateRestaurant(r.id, { coverPhotoId: p.id });
            toast('Cover photo set');
          }}
          onDelete={async (p) => {
            await deletePhoto(p.id);
            toast('Photo deleted');
          }}
        />
      )}
    </div>
  );
}

function DishEntry({ dish, date, onEdit, nested }: { dish: Dish; date?: string; onEdit: () => void; nested?: boolean }) {
  return (
    <button type="button" className={`dish-entry${nested ? ' nested' : ''}`} onClick={onEdit}>
      <span className="dish-name">
        {nested ? formatDate(date) || 'No date' : dish.name}
        {!nested && dish.orderAgain && <Repeat size={14} className="order-again" aria-label="Would order again" />}
        {(dish.notes || (!nested && date) || dish.price) && (
          <span className="muted small dish-sub">
            {[!nested && date ? formatDate(date) : '', dish.price, dish.notes].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      <span className="dish-right">
        {dish.rating != null ? <StarRating value={dish.rating} size={16} showValue /> : <span className="muted small">Not rated</span>}
      </span>
    </button>
  );
}
