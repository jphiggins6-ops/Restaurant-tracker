import { Database, FileSpreadsheet, Map as MapIcon, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { db } from '../db';
import { createBackup, importBackup, parseBackup, type Backup } from '../lib/backup';
import { dateStamp, dishesCsv, downloadFile, restaurantsCsv, restaurantsKml, shareFile, visitsCsv, type ExportData } from '../lib/export';
import type { Restaurant } from '../types';
import { Modal } from './Modal';
import { toast } from './Toast';

interface Props {
  /** Restaurants in the current tab/filter. */
  visible: Restaurant[];
  viewLabel: string;
  /** False when the current view already is everything. */
  showScope: boolean;
  onClose: () => void;
}

export function ExportDialog({ visible, viewLabel, showScope, onClose }: Props) {
  const [scope, setScope] = useState<'visible' | 'all'>(showScope ? 'visible' : 'all');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Backup | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const gather = async (): Promise<ExportData> => {
    const restaurants = scope === 'all' ? await db.restaurants.toArray() : visible;
    const ids = restaurants.map((r) => r.id);
    const [visits, dishes] = await Promise.all([
      db.visits.where('restaurantId').anyOf(ids).toArray(),
      db.dishes.where('restaurantId').anyOf(ids).toArray(),
    ]);
    return { restaurants, visits, dishes };
  };

  const save = async (filename: string, content: string, type: string) => {
    // On phones, offer the share sheet (save to Files, AirDrop, email…); otherwise download.
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (isTouch && (await shareFile(filename, content, type))) return;
    downloadFile(filename, content, type);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const slug =
    scope === 'all'
      ? 'all'
      : viewLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
  const stamp = dateStamp();

  return (
    <Modal title="Export & backup" onClose={onClose}>
      <section className="export-section">
        <h3>Export your list</h3>
        {showScope && (
          <div className="segmented full" role="radiogroup" aria-label="What to export">
            <button
              type="button"
              role="radio"
              aria-checked={scope === 'visible'}
              className={scope === 'visible' ? 'active' : ''}
              onClick={() => setScope('visible')}
            >
              {viewLabel} ({visible.length})
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={scope === 'all'}
              className={scope === 'all' ? 'active' : ''}
              onClick={() => setScope('all')}
            >
              Everything
            </button>
          </div>
        )}
        <div className="export-grid">
          <button
            type="button"
            className="export-option"
            disabled={busy}
            onClick={() => run(async () => save(`restaurants-${slug}-${stamp}.csv`, restaurantsCsv(await gather()), 'text/csv'))}
          >
            <FileSpreadsheet size={22} />
            <strong>Restaurants (CSV)</strong>
            <span className="muted small">Opens in Excel, Numbers or Google Sheets</span>
          </button>
          <button
            type="button"
            className="export-option"
            disabled={busy}
            onClick={() => run(async () => save(`dishes-${slug}-${stamp}.csv`, dishesCsv(await gather()), 'text/csv'))}
          >
            <FileSpreadsheet size={22} />
            <strong>Dishes (CSV)</strong>
            <span className="muted small">Every dish you rated</span>
          </button>
          <button
            type="button"
            className="export-option"
            disabled={busy}
            onClick={() => run(async () => save(`visits-${slug}-${stamp}.csv`, visitsCsv(await gather()), 'text/csv'))}
          >
            <FileSpreadsheet size={22} />
            <strong>Visits (CSV)</strong>
            <span className="muted small">Your dining diary</span>
          </button>
          <button
            type="button"
            className="export-option"
            disabled={busy}
            onClick={() =>
              run(async () =>
                save(`restaurants-${slug}-${stamp}.kml`, restaurantsKml(await gather()), 'application/vnd.google-earth.kml+xml'),
              )
            }
          >
            <MapIcon size={22} />
            <strong>Map (KML)</strong>
            <span className="muted small">Import into Google My Maps or Google Earth</span>
          </button>
        </div>
      </section>

      <section className="export-section">
        <h3>Backup</h3>
        <p className="muted small">
          Your data is saved in this browser only. Make a backup to keep it safe, or to move it to another phone or computer (or share it
          with whoever you go out with).
        </p>
        <div className="export-grid">
          <button
            type="button"
            className="export-option"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const backup = await createBackup(true);
                await save(`restaurant-tracker-backup-${stamp}.json`, JSON.stringify(backup), 'application/json');
              })
            }
          >
            <Database size={22} />
            <strong>Download backup</strong>
            <span className="muted small">Everything, including your photos</span>
          </button>
          <button type="button" className="export-option" disabled={busy} onClick={() => fileInput.current?.click()}>
            <Upload size={22} />
            <strong>Restore from backup</strong>
            <span className="muted small">Load a backup file</span>
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              setPending(parseBackup(await file.text()));
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Could not read that file.', 'error');
            }
          }}
        />
        {pending && (
          <div className="restore-confirm">
            <p>
              This backup has <strong>{pending.restaurants.length}</strong> restaurants, {pending.visits.length} visits,{' '}
              {pending.dishes.length} dishes and {pending.photos.length} photos
              {pending.exportedAt ? ` (made ${new Date(pending.exportedAt).toLocaleDateString()})` : ''}.
            </p>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setPending(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn danger-ghost"
                disabled={busy}
                onClick={() =>
                  confirm('Replace ALL current data with this backup? This cannot be undone.') &&
                  run(async () => {
                    await importBackup(pending, 'replace');
                    toast('Backup restored');
                    setPending(null);
                    onClose();
                  })
                }
              >
                Replace everything
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const res = await importBackup(pending, 'merge');
                    toast(`Merged ${res.restaurants} restaurants`);
                    setPending(null);
                    onClose();
                  })
                }
              >
                Merge
              </button>
            </div>
          </div>
        )}
      </section>
    </Modal>
  );
}
