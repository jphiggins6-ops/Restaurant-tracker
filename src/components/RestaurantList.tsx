import { Bookmark, CheckCircle2, MapPin } from 'lucide-react';
import { formatDate, priceLabel } from '../lib/format';
import { formatDistance } from '../lib/geo';
import { openRestaurant } from '../lib/router';
import { useSettings } from '../lib/settings';
import type { RestaurantSummary } from '../lib/summaries';
import { RestaurantThumb } from './RestaurantThumb';
import { StarRating } from './StarRating';

function city(address?: string): string | undefined {
  if (!address) return undefined;
  const parts = address.split(',').map((p) => p.trim());
  // "123 Main St, Springfield, IL 62701, USA" → "Springfield"
  return parts.length >= 3 ? parts[parts.length - 3] : parts[0];
}

export function RestaurantList({ items, showStatus }: { items: RestaurantSummary[]; showStatus: boolean }) {
  const { useMiles } = useSettings();
  return (
    <ul className="card-list">
      {items.map(({ r, visitCount, lastVisit, distanceKm }) => {
        const meta = [r.cuisine, priceLabel(r.priceLevel), city(r.address)].filter(Boolean);
        return (
          <li key={r.id}>
            <button type="button" className="card" onClick={() => openRestaurant(r.id)}>
              <RestaurantThumb r={r} />
              <div className="card-body">
                <div className="card-title-row">
                  <h3 className="card-title">{r.name}</h3>
                  {showStatus && (
                    <span className={`badge ${r.status}`}>
                      {r.status === 'visited' ? <CheckCircle2 size={12} /> : <Bookmark size={12} />}
                      {r.status === 'visited' ? 'Been' : 'Want'}
                    </span>
                  )}
                </div>
                {meta.length > 0 && <p className="card-meta">{meta.join(' · ')}</p>}
                <div className="card-rating-row">
                  {r.rating != null ? (
                    <StarRating value={r.rating} size={15} showValue />
                  ) : (
                    <span className="muted small">
                      {r.status === 'visited' ? 'Not rated yet' : r.googleRating ? `Google ${r.googleRating}★` : ''}
                    </span>
                  )}
                  {visitCount > 0 && (
                    <span className="muted small">
                      {visitCount} visit{visitCount > 1 ? 's' : ''}
                      {lastVisit ? ` · ${formatDate(lastVisit)}` : ''}
                    </span>
                  )}
                </div>
                {(r.tags.length > 0 || distanceKm != null) && (
                  <div className="card-tags">
                    {distanceKm != null && (
                      <span className="chip ghost">
                        <MapPin size={12} />
                        {formatDistance(distanceKm, useMiles)}
                      </span>
                    )}
                    {r.tags.slice(0, 3).map((t) => (
                      <span key={t} className="chip">
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
