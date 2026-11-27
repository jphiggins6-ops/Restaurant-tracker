import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { UtensilsCrossed } from 'lucide-react';
import { db } from '../db';
import { useGooglePhotos } from '../hooks/useGooglePhotos';
import { useInView } from '../hooks/useInView';
import { useSettings } from '../lib/settings';
import type { Restaurant } from '../types';
import { OwnPhotoImg } from './Photos';

/** Your cover photo, else your newest photo, else (optionally) a Google photo, else a placeholder. */
export function RestaurantThumb({ r, className = 'card-thumb' }: { r: Restaurant; className?: string }) {
  const settings = useSettings();
  const { ref, inView } = useInView<HTMLDivElement>();
  const own = useLiveQuery(async () => {
    if (r.coverPhotoId) {
      const cover = await db.photos.get(r.coverPhotoId);
      if (cover) return cover;
    }
    return (await db.photos.where('[restaurantId+createdAt]').between([r.id, Dexie.minKey], [r.id, Dexie.maxKey]).last()) ?? null;
  }, [r.id, r.coverPhotoId]);
  const wantGoogle = own === null && settings.googlePhotosInList && inView;
  const { photos } = useGooglePhotos(r.googlePlaceId, wantGoogle);

  return (
    <div ref={ref} className={className}>
      {own ? (
        <OwnPhotoImg photo={own} />
      ) : photos[0] ? (
        <img src={photos[0].url} alt="" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      ) : (
        <span className="thumb-placeholder" aria-hidden>
          <UtensilsCrossed size={26} />
        </span>
      )}
    </div>
  );
}
