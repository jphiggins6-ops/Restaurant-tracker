import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Star, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PhotoDraft } from '../db';
import { useObjectUrl } from '../hooks/useObjectUrl';
import type { GooglePhoto } from '../lib/google';
import { resizeAll } from '../lib/images';
import type { Photo } from '../types';
import { toast } from './Toast';

export function OwnPhotoImg({ photo, full, className }: { photo: Pick<Photo, 'blob' | 'thumb'>; full?: boolean; className?: string }) {
  const url = useObjectUrl(full ? photo.blob : (photo.thumb ?? photo.blob));
  return url ? <img src={url} alt="" className={className} loading="lazy" decoding="async" /> : <span className={className} />;
}

export function PhotoPickerButton({
  onPicked,
  label = 'Add photos',
  className = 'btn',
  compact,
}: {
  onPicked: (photos: PhotoDraft[]) => void;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={compact ? label : undefined}
        title={label}
      >
        {busy ? <Loader2 size={18} className="spin" /> : <ImagePlus size={18} />}
        {!compact && <span>{busy ? 'Processing…' : label}</span>}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const files = e.target.files;
          if (!files?.length) return;
          setBusy(true);
          try {
            const { photos, failed } = await resizeAll(files);
            if (failed) toast(`${failed} photo${failed > 1 ? 's' : ''} couldn't be read (unsupported format?).`, 'error');
            if (photos.length) onPicked(photos);
          } finally {
            setBusy(false);
            e.target.value = '';
          }
        }}
      />
    </>
  );
}

export function DraftThumb({ draft, onRemove }: { draft: PhotoDraft; onRemove: () => void }) {
  return (
    <div className="thumb">
      <OwnPhotoImg photo={draft} />
      <button type="button" className="thumb-remove" onClick={onRemove} aria-label="Remove photo">
        <X size={14} />
      </button>
    </div>
  );
}

export type LightboxItem = { kind: 'own'; photo: Photo } | { kind: 'google'; photo: GooglePhoto };

interface LightboxProps {
  items: LightboxItem[];
  index: number;
  onClose: () => void;
  onDelete?: (photo: Photo) => void;
  onSetCover?: (photo: Photo) => void;
  coverPhotoId?: string;
}

export function Lightbox({ items, index: startIndex, onClose, onDelete, onSetCover, coverPhotoId }: LightboxProps) {
  const [index, setIndex] = useState(startIndex);
  const ref = useRef<HTMLDialogElement>(null);
  const item = items[Math.min(index, items.length - 1)];
  const touchX = useRef<number>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const onCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    d?.addEventListener('cancel', onCancel);
    return () => d?.removeEventListener('cancel', onCancel);
  }, [onClose]);

  useEffect(() => {
    if (!items.length) onClose();
  }, [items.length, onClose]);

  const go = (delta: number) => setIndex((i) => (i + delta + items.length) % items.length);

  if (!item) return null;
  return (
    <dialog
      ref={ref}
      className="lightbox"
      aria-label="Photo viewer"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div className="lightbox-top">
        <span className="lightbox-count">
          {index + 1} / {items.length}
        </span>
        <div className="lightbox-actions">
          {item.kind === 'own' && onSetCover && (
            <button
              type="button"
              className={`icon-btn light${coverPhotoId === item.photo.id ? ' active' : ''}`}
              onClick={() => onSetCover(item.photo)}
              aria-label="Use as cover photo"
              title="Use as cover photo"
            >
              <Star size={20} />
            </button>
          )}
          {item.kind === 'own' && onDelete && (
            <button
              type="button"
              className="icon-btn light"
              onClick={() => {
                if (confirm('Delete this photo?')) onDelete(item.photo);
              }}
              aria-label="Delete photo"
              title="Delete photo"
            >
              <Trash2 size={20} />
            </button>
          )}
          <button type="button" className="icon-btn light" onClick={onClose} aria-label="Close" autoFocus>
            <X size={22} />
          </button>
        </div>
      </div>
      <div className="lightbox-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {item.kind === 'own' ? <OwnPhotoImg photo={item.photo} full /> : <img src={item.photo.fullUrl} alt="" />}
      </div>
      {item.kind === 'google' && <GoogleAttribution photo={item.photo} light />}
      {items.length > 1 && (
        <>
          <button type="button" className="lightbox-nav prev" onClick={() => go(-1)} aria-label="Previous photo">
            <ChevronLeft size={28} />
          </button>
          <button type="button" className="lightbox-nav next" onClick={() => go(1)} aria-label="Next photo">
            <ChevronRight size={28} />
          </button>
        </>
      )}
    </dialog>
  );
}

export function GoogleAttribution({ photo, light }: { photo: GooglePhoto; light?: boolean }) {
  if (!photo.attributions.length) return <p className={`attribution${light ? ' light' : ''}`}>Photo: Google</p>;
  return (
    <p className={`attribution${light ? ' light' : ''}`}>
      Photo:{' '}
      {photo.attributions.map((a, i) => (
        <span key={i}>
          {i > 0 && ', '}
          {a.uri ? (
            <a href={a.uri} target="_blank" rel="noreferrer">
              {a.name}
            </a>
          ) : (
            a.name
          )}
        </span>
      ))}{' '}
      via Google
    </p>
  );
}
