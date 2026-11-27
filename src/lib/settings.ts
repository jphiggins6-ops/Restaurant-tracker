import { useSyncExternalStore } from 'react';

export interface Settings {
  googleApiKey: string;
  useMiles: boolean;
  /** Load a Google photo for list cards that have none of your own (uses more API quota). */
  googlePhotosInList: boolean;
}

const KEY = 'restaurant-tracker:settings';
const listeners = new Set<() => void>();

function defaultMiles(): boolean {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    return region === 'US' || region === 'GB' || region === 'LR' || region === 'MM';
  } catch {
    return false;
  }
}

function read(): Settings {
  let stored: Partial<Settings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    /* ignore */
  }
  return {
    googleApiKey: stored.googleApiKey ?? '',
    useMiles: stored.useMiles ?? defaultMiles(),
    googlePhotosInList: stored.googlePhotosInList ?? true,
  };
}

let current: Settings = read();

export function getSettings(): Settings {
  return current;
}

export function saveSettings(changes: Partial<Settings>) {
  current = { ...current, ...changes };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage unavailable: keep in memory for this session */
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

/** Key typed into Settings wins; otherwise one baked in at build time. */
export function effectiveGoogleKey(s: Settings = current): string {
  return s.googleApiKey.trim() || (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();
}

/** Small helper for remembering UI choices (tab, view mode, sort). */
export function loadPref<T>(name: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`restaurant-tracker:${name}`);
    return v == null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}

export function savePref(name: string, value: unknown) {
  try {
    localStorage.setItem(`restaurant-tracker:${name}`, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
