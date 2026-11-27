import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { priceLabel } from '../lib/format';
import { getCurrentPosition, type LatLng } from '../lib/geo';
import { openRestaurant } from '../lib/router';
import { loadPref, savePref } from '../lib/settings';
import type { RestaurantSummary } from '../lib/summaries';
import type { ListStatus } from '../types';
import { StarRating } from './StarRating';
import { toast } from './Toast';

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const PIN_SVG = (inner: string) =>
  `<svg viewBox="0 0 32 42" width="32" height="42" aria-hidden="true"><path d="M16 1C7.7 1 1 7.6 1 15.8 1 27 16 41 16 41s15-14 15-25.2C31 7.6 24.3 1 16 1z" fill="currentColor" stroke="#fff" stroke-width="2"/>${inner}</svg>`;
const CHECK = '<path d="M10 16.5l4 4 8-8.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
const BOOKMARK = '<path d="M11 9h10v14l-5-3.5-5 3.5z" fill="#fff"/>';

const iconCache = new Map<string, L.DivIcon>();
export function pinIcon(status: ListStatus | 'new'): L.DivIcon {
  let icon = iconCache.get(status);
  if (!icon) {
    icon = L.divIcon({
      className: `pin pin-${status}`,
      html: PIN_SVG(status === 'visited' ? CHECK : status === 'wishlist' ? BOOKMARK : '<circle cx="16" cy="15.5" r="5" fill="#fff"/>'),
      iconSize: [32, 42],
      iconAnchor: [16, 41],
      popupAnchor: [0, -36],
    });
    iconCache.set(status, icon);
  }
  return icon;
}

function FitToItems({ points, fitKey }: { points: [number, number][]; fitKey: string }) {
  const map = useMap();
  const lastKey = useRef<string>(null);
  useEffect(() => {
    if (lastKey.current === fitKey) return;
    lastKey.current = fitKey;
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 14));
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
  }, [fitKey, points, map]);
  return null;
}

function RememberView() {
  useMapEvents({
    moveend(e) {
      const m = e.target as L.Map;
      const c = m.getCenter();
      savePref('mapView', { lat: c.lat, lng: c.lng, zoom: m.getZoom() });
    },
  });
  return null;
}

function LocateButton({ onLocated }: { onLocated: (p: LatLng) => void }) {
  const map = useMap();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Don't let taps on the button reach the map (e.g. the location picker's click handler).
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current);
      L.DomEvent.disableScrollPropagation(ref.current);
    }
  }, []);
  return (
    <div className="leaflet-top leaflet-right" ref={ref}>
      <div className="leaflet-control">
        <button
          type="button"
          className="map-control-btn"
          aria-label="Show my location"
          title="Show my location"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const p = await getCurrentPosition();
              onLocated(p);
              map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 14));
            } catch (e) {
              toast(e instanceof Error ? e.message : 'Could not get your location.', 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          <LocateFixed size={18} />
        </button>
      </div>
    </div>
  );
}

/** Keeps Leaflet sized correctly when its container is shown/resized. */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(el);
    return () => obs.disconnect();
  }, [map]);
  return null;
}

export function MapView({ items, here, onLocated }: { items: RestaurantSummary[]; here?: LatLng; onLocated: (p: LatLng) => void }) {
  const located = useMemo(() => items.filter(({ r }) => r.lat != null && r.lng != null), [items]);
  const points = useMemo(() => located.map(({ r }) => [r.lat!, r.lng!] as [number, number]), [located]);
  const fitKey = useMemo(
    () =>
      located
        .map(({ r }) => r.id)
        .sort()
        .join(','),
    [located],
  );
  const saved = loadPref<{ lat: number; lng: number; zoom: number } | null>('mapView', null);
  const missing = items.length - located.length;

  return (
    <div className="map-wrap">
      <MapContainer center={saved ? [saved.lat, saved.lng] : [39.5, -98.35]} zoom={saved?.zoom ?? 4} className="map" worldCopyJump>
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
        <AutoResize />
        <FitToItems points={points} fitKey={fitKey} />
        <RememberView />
        <LocateButton onLocated={onLocated} />
        {here && (
          <CircleMarker
            center={[here.lat, here.lng]}
            radius={7}
            pathOptions={{ color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }}
          />
        )}
        {located.map(({ r, visitCount }) => (
          <Marker key={r.id} position={[r.lat!, r.lng!]} icon={pinIcon(r.status)} title={r.name} alt={r.name}>
            <Popup>
              <div className="map-popup">
                <strong>{r.name}</strong>
                <span className="muted small">{[r.cuisine, priceLabel(r.priceLevel)].filter(Boolean).join(' · ')}</span>
                {r.rating != null && <StarRating value={r.rating} size={14} showValue />}
                {visitCount > 0 && (
                  <span className="muted small">
                    {visitCount} visit{visitCount > 1 ? 's' : ''}
                  </span>
                )}
                <button type="button" className="btn small primary" onClick={() => openRestaurant(r.id)}>
                  Open
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-legend">
        <span>
          <i className="dot wishlist" /> Want to go
        </span>
        <span>
          <i className="dot visited" /> Been there
        </span>
        {missing > 0 && <span className="muted">{missing} without a location</span>}
      </div>
    </div>
  );
}

/** Small static map on a restaurant's page. */
export function MiniMap({ lat, lng, status }: { lat: number; lng: number; status: ListStatus }) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={15}
      className="mini-map"
      scrollWheelZoom={false}
      dragging={!L.Browser.mobile}
      attributionControl
    >
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
      <AutoResize />
      <Recenter lat={lat} lng={lng} />
      <Marker position={[lat, lng]} icon={pinIcon(status)} />
    </MapContainer>
  );
}

function Recenter({ lat, lng, onlyIfOutside }: { lat: number; lng: number; onlyIfOutside?: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (onlyIfOutside && map.getBounds().contains([lat, lng])) return;
    map.setView([lat, lng], onlyIfOutside ? Math.max(map.getZoom(), 16) : map.getZoom());
  }, [lat, lng, map, onlyIfOutside]);
  return null;
}

function ClickToSet({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

/** Tap the map (or drag the pin) to set a restaurant's location. */
export function LocationPicker({ value, onChange }: { value?: LatLng; onChange: (p: LatLng) => void }) {
  const saved = loadPref<{ lat: number; lng: number; zoom: number } | null>('mapView', null);
  const center: [number, number] = value ? [value.lat, value.lng] : saved ? [saved.lat, saved.lng] : [39.5, -98.35];
  return (
    <MapContainer center={center} zoom={value ? 16 : (saved?.zoom ?? 4)} className="picker-map">
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
      <AutoResize />
      <ClickToSet onPick={onChange} />
      {value && <Recenter lat={value.lat} lng={value.lng} onlyIfOutside />}
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={pinIcon('new')}
          draggable
          eventHandlers={{
            dragend(e) {
              const ll = (e.target as L.Marker).getLatLng();
              onChange({ lat: ll.lat, lng: ll.lng });
            },
          }}
        />
      )}
      <LocateButton onLocated={onChange} />
    </MapContainer>
  );
}
