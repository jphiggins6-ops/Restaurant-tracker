import { useEffect, useRef, useSyncExternalStore } from 'react';

interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'error';
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(message: string, kind: ToastItem['kind'] = 'info') {
  const id = nextId++;
  items = [...items, { id, message, kind }].slice(-3);
  emit();
  setTimeout(
    () => {
      items = items.filter((t) => t.id !== id);
      emit();
    },
    kind === 'error' ? 6000 : 3000,
  );
}

export function Toasts() {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => items,
  );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Dialogs live in the browser's "top layer", above any z-index. Re-opening the toast
    // container as a popover puts it above whatever dialog is open.
    const el = ref.current;
    if (!el || !('showPopover' in el)) return;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
      if (list.length) el.showPopover();
    } catch {
      /* ignore */
    }
  }, [list]);
  return (
    <div ref={ref} className="toasts" role="status" aria-live="polite" popover="manual">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
