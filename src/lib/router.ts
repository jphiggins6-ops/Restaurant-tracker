import { useEffect, useState } from 'react';

export type Route = { name: 'home' } | { name: 'restaurant'; id: string };

function parse(hash: string): Route {
  const m = hash.match(/^#\/r\/([^/?#]+)/);
  if (m) return { name: 'restaurant', id: decodeURIComponent(m[1]) };
  return { name: 'home' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

let openedFromHome = false;

export function openRestaurant(id: string) {
  openedFromHome = parse(window.location.hash).name === 'home';
  window.location.hash = `#/r/${encodeURIComponent(id)}`;
}

export function goHome() {
  // Going "back" keeps the home screen's history entry (and the browser back button) consistent.
  if (openedFromHome) {
    openedFromHome = false;
    window.history.back();
  } else {
    window.location.hash = '#/';
  }
}
