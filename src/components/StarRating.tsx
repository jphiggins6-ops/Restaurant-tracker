import { Star } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatRating } from '../lib/format';

interface Props {
  value?: number;
  onChange?: (value: number | undefined) => void;
  size?: number;
  label?: string;
  /** Show the number next to the stars (editable when the rating is). */
  showValue?: boolean;
}

const STARS = [1, 2, 3, 4, 5];

const round = (v: number) => Math.round(Math.min(5, Math.max(0, v)) * 100) / 100;

/**
 * Five stars on a continuous scale (0.01 precision). Tap or drag across the stars to set the
 * rating, type an exact number, or use the arrow keys (Shift for fine steps). Dragging to the
 * far left clears it.
 */
export function StarRating({ value, onChange, size = 20, label = 'Rating', showValue }: Props) {
  const [drag, setDrag] = useState<number>();
  const [text, setText] = useState<string>();
  const starsRef = useRef<HTMLSpanElement>(null);
  const interactive = !!onChange;
  const shown = drag ?? value ?? 0;

  const valueAt = (clientX: number) => {
    const rect = starsRef.current!.getBoundingClientRect();
    return round(((clientX - rect.left) / rect.width) * 5);
  };
  const commit = (v: number | undefined) => onChange?.(v == null || v < 0.05 ? undefined : round(v));

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.01 : 0.1;
    const v = value ?? 0;
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = v + step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = v - step;
    else if (e.key === 'Home') next = 0.1;
    else if (e.key === 'End') next = 5;
    else if (e.key === 'Backspace' || e.key === 'Delete') next = 0;
    else return;
    e.preventDefault();
    commit(next);
  };

  const stars = (
    <span className="stars-track" ref={starsRef}>
      {STARS.map((star) => {
        const fill = Math.max(0, Math.min(1, shown - (star - 1)));
        return (
          <span key={star} className="star" style={{ width: size, height: size }}>
            <Star className="star-empty" size={size} strokeWidth={1.5} aria-hidden />
            <span className="star-fill" style={{ width: `${fill * 100}%` }}>
              <Star size={size} strokeWidth={1.5} aria-hidden />
            </span>
          </span>
        );
      })}
    </span>
  );

  if (!interactive) {
    return (
      <span className="stars" role="img" aria-label={value != null ? `${formatRating(value)} out of 5 stars` : 'Not rated'}>
        {stars}
        {showValue && value != null && <span className="stars-value">{formatRating(value)}</span>}
      </span>
    );
  }

  return (
    <div className="stars-editor">
      <div
        className="stars interactive"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={value ?? 0}
        aria-valuetext={value != null ? `${formatRating(value)} out of 5 stars` : 'Not rated'}
        onKeyDown={onKey}
        onPointerDown={(e: PointerEvent) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(valueAt(e.clientX));
        }}
        onPointerMove={(e: PointerEvent) => {
          if (drag != null) setDrag(valueAt(e.clientX));
        }}
        onPointerUp={(e: PointerEvent) => {
          if (drag == null) return;
          commit(valueAt(e.clientX));
          setDrag(undefined);
        }}
        onPointerCancel={() => setDrag(undefined)}
      >
        {stars}
      </div>
      {showValue && (
        <input
          className="stars-input"
          type="number"
          inputMode="decimal"
          min={0}
          max={5}
          step={0.01}
          placeholder="–"
          aria-label={`${label} (number)`}
          value={text ?? (drag != null ? formatRating(drag) : value != null ? formatRating(value) : '')}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            if (text != null) commit(text.trim() === '' ? undefined : Number(text));
            setText(undefined);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      )}
    </div>
  );
}
