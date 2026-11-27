import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { effectiveGoogleKey, saveSettings, useSettings } from '../lib/settings';
import { Modal } from './Modal';
import { toast } from './Toast';

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useSettings();
  const [key, setKey] = useState(settings.googleApiKey);
  const [showKey, setShowKey] = useState(false);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean }>();
  const buildKey = !!(import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();

  useEffect(() => {
    (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const persisted = (await navigator.storage?.persisted?.()) ?? false;
        if (est) setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
      } catch {
        /* not supported */
      }
    })();
  }, []);

  const saveKey = () => {
    const changed = key.trim() !== settings.googleApiKey.trim();
    saveSettings({ googleApiKey: key.trim() });
    if (changed) {
      // The Google Maps script can only be loaded once per page, so reload to apply a new key.
      toast('Key saved. Reloading…');
      setTimeout(() => window.location.reload(), 600);
    } else onClose();
  };

  return (
    <Modal
      title="Settings"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn primary" onClick={saveKey}>
            Save
          </button>
        </>
      }
    >
      <div className="form">
        <section className="settings-section">
          <h3>Google Maps photos & search</h3>
          <p className="muted small">
            Optional. With a Google Maps Platform API key you can search Google Maps when adding a restaurant and see its Google photos,
            rating, website and phone number. Without one, search uses OpenStreetMap and only your own photos are shown.
          </p>
          <label className="field">
            <span>
              API key {buildKey && !settings.googleApiKey && <em className="muted">(a key is built into this copy of the app)</em>}
            </span>
            <div className="input-with-btn">
              <input
                type={showKey ? 'text' : 'password'}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="AIza…"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          <p className="small">{effectiveGoogleKey() ? '✅ Google is enabled.' : 'Google is not set up.'}</p>
          <details className="help">
            <summary>How to get a key (about 5 minutes)</summary>
            <ol>
              <li>
                Open the{' '}
                <a href="https://console.cloud.google.com/google/maps-apis/start" target="_blank" rel="noreferrer">
                  Google Maps Platform console
                </a>{' '}
                and create a project. Google asks for a billing account, but personal use like this normally stays inside the free monthly
                usage.
              </li>
              <li>
                Enable <strong>Maps JavaScript API</strong> and <strong>Places API (New)</strong>.
              </li>
              <li>
                Under <em>Keys &amp; Credentials</em>, create an API key. Restrict it to <em>Websites</em> and add this site's address:{' '}
                <code>{`${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}*`}</code>
              </li>
              <li>Paste the key above and press Save. The key is stored only on this device.</li>
            </ol>
          </details>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.googlePhotosInList}
              onChange={(e) => saveSettings({ googlePhotosInList: e.target.checked })}
            />
            Show Google photos in the list when I haven't added my own (uses more of your Google quota)
          </label>
        </section>

        <section className="settings-section">
          <h3>Units</h3>
          <div className="segmented" role="radiogroup" aria-label="Distance units">
            <button
              type="button"
              role="radio"
              aria-checked={settings.useMiles}
              className={settings.useMiles ? 'active' : ''}
              onClick={() => saveSettings({ useMiles: true })}
            >
              Miles
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!settings.useMiles}
              className={!settings.useMiles ? 'active' : ''}
              onClick={() => saveSettings({ useMiles: false })}
            >
              Kilometres
            </button>
          </div>
        </section>

        {storage && (
          <section className="settings-section">
            <h3>Storage</h3>
            <p className="small">
              Using {formatBytes(storage.usage)}
              {storage.quota ? ` of ${formatBytes(storage.quota)} available` : ''}.{' '}
              {storage.persisted
                ? 'The browser will keep this data.'
                : 'The browser may clear this data if the device runs low on space, so make backups.'}
            </p>
          </section>
        )}
      </div>
    </Modal>
  );
}
