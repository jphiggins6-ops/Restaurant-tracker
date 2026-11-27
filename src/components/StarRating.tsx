import { Star } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { formatRating } from '../lib/format';

interface Props {
  value?: number;
  onChange?: (value: number | undefined) => void;
  size?: number;
  label?: string;
  /** Show the number next to the stars. */
  showValue?: boolean;
}

const STARS = [1, 2, 3, 4, 5];

/** Five stars with half-star precision. Tap a star's left half for a half star; tap your current rating again to clear it. */
export function StarRating({ value, onChange, size = 20, label = 'Rating', showValue }: Props) {
  const [hover, setHover] = useState<number>();
  const ref = useRef<HTMLDivElement>(null);
  const interactive = !!onChange;
  const shown = hover ?? value ?? 0;

  const valueAt = (e: MouseEvent, star: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientX - rect.left < rect.width / 2 ? star - 0.5 : star;
  };

  const onKey = (e: KeyboardEvent) => {
    if (!onChange) return;
    const v = value ?? 0;
    let next: number | undefined;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(5, v + 0.5);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, v - 0.5);
    else if (e.key === 'Home') next = 0.5;
    else if (e.key === 'End') next = 5;
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') next = 0;
    else if (/^[1-5]$/.test(e.key)) next = Number(e.key);
    else return;
    e.preventDefault();
    onChange(next === 0 ? undefined : next);
  };

  const stars = STARS.map((star) => {
    const fill = Math.max(0, Math.min(1, shown - (star - 1)));
    return (
      <span
        key={star}
        className="star"
        style={{ width: size, height: size }}
        onPointerMove={interactive ? (e) => setHover(valueAt(e, star)) : undefined}
        onPointerLeave={interactive ? () => setHover(undefined) : undefined}
        onClick={
          interactive
            ? (e) => {
                const v = valueAt(e, star);
                onChange!(v === value ? undefined : v);
                setHover(undefined);
                ref.current?.focus();
              }
            : undefined
        }
      >
        <Star className="star-empty" size={size} strokeWidth={1.5} aria-hidden />
        <span className="star-fill" style={{ width: `${fill * 100}%` }}>
          <Star size={size} strokeWidth={1.5} aria-hidden />
        </span>
      </span>
    );
  });

  if (!interactive) {
    return (
      <span className="stars" role="img" aria-label={value != null ? `${formatRating(value)} out of 5 stars` : 'Not rated'}>
        {stars}
        {showValue && value != null && <span className="stars-value">{formatRating(value)}</span>}
      </span>
    );
  }

  return (
    <div
      ref={ref}
      className="stars interactive"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value ?? 0}
      aria-valuetext={value != null ? `${formatRating(value)} out of 5 stars` : 'Not rated'}
      onKeyDown={onKey}
    >
      {stars}
      {showValue && <span className="stars-value">{value != null ? formatRating(value) : '–'}</span>}
    </div>
  );
}
