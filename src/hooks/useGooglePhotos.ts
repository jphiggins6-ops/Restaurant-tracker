import { useEffect, useState } from 'react';
import { fetchGooglePhotos, hasGoogleKey, type GooglePhoto } from '../lib/google';
import { useSettings } from '../lib/settings';

export function useGooglePhotos(placeId: string | undefined, enabled = true) {
  const settings = useSettings();
  const [photos, setPhotos] = useState<GooglePhoto[]>([]);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const active = enabled && !!placeId && hasGoogleKey();

  useEffect(() => {
    if (!active || !placeId) {
      setPhotos([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    fetchGooglePhotos(placeId)
      .then((p) => !cancelled && setPhotos(p))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [placeId, active, settings.googleApiKey]);

  return { photos, error, loading, active };
}
