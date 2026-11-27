import { useLiveQuery } from 'dexie-react-hooks';
import { Download, List, Map as MapIcon, Plus, Search, Settings as SettingsIcon, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AddRestaurantDialog } from './components/AddRestaurantDialog';
import { ExportDialog } from './components/ExportDialog';
import { MapView } from './components/MapView';
import { RestaurantDetail } from './components/RestaurantDetail';
import { RestaurantList } from './components/RestaurantList';
import { SettingsDialog } from './components/SettingsDialog';
import { Toasts, toast } from './components/Toast';
import { db, requestPersistentStorage } from './db';
import { STATUS_LABEL } from './lib/format';
import { getCurrentPosition, type LatLng } from './lib/geo';
import { useRoute } from './lib/router';
import { loadPref, savePref } from './lib/settings';
import { SORT_LABELS, applyFilters, facets, sortSummaries, summarize, type Filters, type SortKey } from './lib/summaries';
import type { ListStatus } from './types';

type Tab = Filters['status'];
type ViewMode = 'list' | 'map';

const TAB_LABEL: Record<Tab, string> = { wishlist: STATUS_LABEL.wishlist, visited: STATUS_LABEL.visited, all: 'All' };

function usePref<T>(name: string, fallback: T) {
  const [value, setValue] = useState<T>(() => loadPref(name, fallback));
  useEffect(() => savePref(name, value), [name, value]);
  return [value, setValue] as const;
}

export default function App() {
  const route = useRoute();
  const restaurants = useLiveQuery(() => db.restaurants.toArray(), []);
  const visits = useLiveQuery(() => db.visits.toArray(), []) ?? [];
  const dishes = useLiveQuery(() => db.dishes.toArray(), []) ?? [];

  const [tab, setTab] = usePref<Tab>('tab', 'wishlist');
  const [view, setView] = usePref<ViewMode>('view', 'list');
  const [sort, setSort] = usePref<SortKey>('sort', 'recent');
  const [minRating, setMinRating] = usePref<number>('minRating', 0);
  const [query, setQuery] = useState('');
  const [facet, setFacet] = useState<string>();
  const [here, setHere] = useState<LatLng>();
  const [dialog, setDialog] = useState<'add' | 'export' | 'settings' | null>(null);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  // "Nearest" needs your location.
  useEffect(() => {
    if (sort !== 'distance' || here) return;
    getCurrentPosition()
      .then(setHere)
      .catch((e: Error) => {
        toast(`${e.message} Sorting by recently added instead.`, 'error');
        setSort('recent');
      });
  }, [sort, here, setSort]);

  const all = useMemo(() => summarize(restaurants ?? [], visits, dishes, here), [restaurants, visits, dishes, here]);
  const counts = useMemo(
    () => ({
      wishlist: all.filter((s) => s.r.status === 'wishlist').length,
      visited: all.filter((s) => s.r.status === 'visited').length,
      all: all.length,
    }),
    [all],
  );
  const inTab = useMemo(() => all.filter((s) => tab === 'all' || s.r.status === tab), [all, tab]);
  const tabFacets = useMemo(() => facets(inTab.map((s) => s.r)).slice(0, 14), [inTab]);
  const shown = useMemo(
    () => sortSummaries(applyFilters(all, { status: tab, query, facet, minRating }), sort),
    [all, tab, query, facet, minRating, sort],
  );
  const allTags = useMemo(() => [...new Set((restaurants ?? []).flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b)), [restaurants]);

  // Drop a cuisine/tag filter that no longer applies in this tab.
  useEffect(() => {
    if (facet && !tabFacets.some((f) => f.key === facet)) setFacet(undefined);
  }, [facet, tabFacets]);

  // Keep the list's scroll position when going to a restaurant and back.
  const scrollY = useRef(0);
  const prevRoute = useRef(route.name);
  useLayoutEffect(() => {
    if (prevRoute.current === 'home' && route.name === 'restaurant') window.scrollTo(0, 0);
    if (prevRoute.current === 'restaurant' && route.name === 'home') window.scrollTo(0, scrollY.current);
    prevRoute.current = route.name;
  }, [route.name]);
  useEffect(() => {
    if (route.name !== 'home') return;
    const onScroll = () => (scrollY.current = window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [route.name]);

  const filtersActive = !!query || !!facet || minRating > 0;
  const clearFilters = () => {
    setQuery('');
    setFacet(undefined);
    setMinRating(0);
  };
  const defaultStatus: ListStatus = tab === 'visited' ? 'visited' : 'wishlist';
  const loading = restaurants === undefined;

  return (
    <>
      <div
        className={`home${route.name === 'home' ? '' : ' hidden'}${view === 'map' && all.length > 0 ? ' map-mode' : ''}`}
        aria-hidden={route.name !== 'home'}
      >
        <header className="topbar">
          <div className="brand">
            <span className="brand-icon" aria-hidden>
              <UtensilsCrossed size={18} />
            </span>
            <span>Restaurant Tracker</span>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setDialog('export')}
              aria-label="Export and backup"
              title="Export & backup"
            >
              <Download size={20} />
            </button>
            <button type="button" className="icon-btn" onClick={() => setDialog('settings')} aria-label="Settings" title="Settings">
              <SettingsIcon size={20} />
            </button>
          </div>
        </header>

        <nav className="tabs" role="tablist" aria-label="Lists">
          {(['wishlist', 'visited', 'all'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={`tab ${t}${tab === t ? ' active' : ''}`}
              onClick={() => setTab(t)}
            >
              {TAB_LABEL[t]}
              <span className="tab-count">{counts[t]}</span>
            </button>
          ))}
        </nav>

        {all.length > 0 && (
          <>
            <div className="toolbar">
              <div className="search-input">
                <Search size={18} aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, dish, tag…"
                  aria-label="Search your restaurants"
                />
                {query && (
                  <button type="button" className="icon-btn tiny" onClick={() => setQuery('')} aria-label="Clear search">
                    <X size={16} />
                  </button>
                )}
              </div>
              <div className="segmented view-toggle" role="radiogroup" aria-label="View">
                <button
                  type="button"
                  role="radio"
                  aria-label="List"
                  aria-checked={view === 'list'}
                  className={view === 'list' ? 'active' : ''}
                  onClick={() => setView('list')}
                >
                  <List size={18} /> <span>List</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-label="Map"
                  aria-checked={view === 'map'}
                  className={view === 'map' ? 'active' : ''}
                  onClick={() => setView('map')}
                >
                  <MapIcon size={18} /> <span>Map</span>
                </button>
              </div>
            </div>

            <div className="filter-row">
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort by" className="select-pill">
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SORT_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                aria-label="Minimum rating"
                className="select-pill"
              >
                <option value={0}>Any rating</option>
                <option value={3}>3★ and up</option>
                <option value={4}>4★ and up</option>
                <option value={4.5}>4.5★ and up</option>
              </select>
              {tabFacets.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`chip button${facet === f.key ? ' active' : ''}`}
                  aria-pressed={facet === f.key}
                  onClick={() => setFacet(facet === f.key ? undefined : f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </>
        )}

        <main className={`content view-${view}`}>
          {loading ? null : all.length === 0 ? (
            <div className="welcome">
              <span className="welcome-icon" aria-hidden>
                <UtensilsCrossed size={36} />
              </span>
              <h2>Start your restaurant list</h2>
              <p>Save places you want to try, log your visits, and rate every dish.</p>
              <button type="button" className="btn primary big" onClick={() => setDialog('add')}>
                <Plus size={20} /> Add a restaurant
              </button>
              <p className="muted small">
                Tip: add a Google Maps API key in{' '}
                <button type="button" className="link-btn inline" onClick={() => setDialog('settings')}>
                  Settings
                </button>{' '}
                to search Google and see Google photos.
              </p>
            </div>
          ) : view === 'map' ? (
            <MapView items={shown} here={here} onLocated={setHere} />
          ) : shown.length === 0 ? (
            <div className="empty">
              {filtersActive ? (
                <>
                  <p>No restaurants match.</p>
                  <button type="button" className="btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                </>
              ) : tab === 'wishlist' ? (
                <p>Nothing on your Want to go list yet. Tap + to add a place you'd like to try.</p>
              ) : (
                <p>No places here yet. Log a visit to a restaurant, or add one you've already been to.</p>
              )}
            </div>
          ) : (
            <RestaurantList items={shown} showStatus={tab === 'all'} />
          )}
          {view === 'map' && filtersActive && (
            <button type="button" className="map-filter-note" onClick={clearFilters}>
              Showing {shown.length} of {inTab.length}. Clear filters
            </button>
          )}
        </main>

        <button type="button" className="fab" onClick={() => setDialog('add')} aria-label="Add restaurant">
          <Plus size={26} />
          <span>Add</span>
        </button>
      </div>

      {route.name === 'restaurant' && <RestaurantDetail id={route.id} allTags={allTags} />}

      {dialog === 'add' && (
        <AddRestaurantDialog
          defaultStatus={defaultStatus}
          existing={restaurants ?? []}
          allTags={allTags}
          here={here}
          onClose={() => setDialog(null)}
          onAdded={(_id, status) => {
            setDialog(null);
            if (tab !== 'all' && tab !== status) setTab(status);
          }}
          onOpenSettings={() => setDialog('settings')}
        />
      )}
      {dialog === 'export' && (
        <ExportDialog
          visible={shown.map((s) => s.r)}
          viewLabel={filtersActive ? `${TAB_LABEL[tab]} (filtered)` : TAB_LABEL[tab]}
          showScope={tab !== 'all' || filtersActive}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'settings' && <SettingsDialog onClose={() => setDialog(null)} />}
      <Toasts />
    </>
  );
}
