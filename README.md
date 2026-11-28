# Restaurant Tracker

A personal app for keeping track of restaurants: the places you want to try, the places you've been, every visit, and how each dish was.

It runs in the browser and installs on a phone's home screen. There are no accounts and no server: your data stays on your device.

## Features

- **Two lists: _Want to go_ and _Been there_**, plus an _All_ view. Logging a visit moves a place from _Want to go_ to _Been there_ automatically.
- **List or map view** of any list, with search (it also matches dish names, tags and notes), cuisine and tag filters, a minimum-rating filter, and sorting (recently added, name, rating, last visited, most visited, nearest).
- **Star ratings with half stars**, for each restaurant overall, for each visit and for each dish. The _Dishes_ section on a restaurant page groups repeat orders and shows their average.
- **Visits**: date, who you went with, the occasion, notes, the dishes you ordered (with a rating, notes, price, "would order again" and a photo for each) and photos.
- **Your own photos**, resized on your device so they don't fill up the phone. Tap one to view it full screen, set it as the cover photo, or delete it.
- **Google Maps photos and search** (optional, needs a free Google API key; see below). When you add a place from Google search you get its photos, Google rating, price level, cuisine, website, phone number and a Google Maps link.
  Without a key, search uses OpenStreetMap instead and you can still drop a pin on the map by hand.
- **Export**: restaurants, dishes and visits as CSV (for Excel, Numbers or Google Sheets), and the map as KML (for Google My Maps or Google Earth). You can export the current list or filter, or everything.
- **Backup and restore**: one JSON file with everything, including your photos.
- Works offline once loaded, and has a dark mode.

## Using Google Maps photos

1. In the [Google Maps Platform console](https://console.cloud.google.com/google/maps-apis/start), create a project. Google asks for a billing account, but this kind of personal use normally stays within the free monthly usage. You can also set a budget alert or quota to be sure.
2. Enable **Maps JavaScript API** and **Places API (New)**.
3. Create an API key under _Keys & Credentials_. Restrict it to **Websites** and add your app's address (for example `https://<your-user>.github.io/Restaurant-tracker/*`, and `http://localhost:5173/*` for development).
4. In the app, open **Settings** (the gear icon), paste the key and press Save. The key is stored only on that device.

   Alternatively, add a repository secret named `GOOGLE_MAPS_API_KEY` and the deploy workflow builds it into the site, so whoever uses the app doesn't have to paste it.

Following Google's terms, the app stores only the Google Place ID. Photos are fetched fresh when you look at a restaurant, and each one shows its photographer credit. To save API usage you can turn off "Show Google photos in the list" in Settings, so Google photos are loaded only on a restaurant's own page.

## Your data

Everything is stored in the browser's IndexedDB on the device you're using. That means:

- **Make backups.** Use _Export & backup → Download backup_ now and then. Browsers can clear site data, and the app asks the browser to keep it but can't guarantee it.
- **Moving to another device:** download a backup on one device and _Restore from backup_ on the other.
- **Sharing a list with someone:** each of you can send the other a backup and choose **Merge**. Merging matches records by ID, keeps the more recently edited copy of anything you both changed, and never creates duplicates. (Merging doesn't carry deletions across.)

## Install it on your phone

Open the site in Safari (iPhone) or Chrome (Android) and choose **Add to Home Screen**. It then opens full screen like an app and works offline.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run build      # type-check and production build into dist/
npm run format     # Prettier
```

Stack: React 19, TypeScript, Vite, Leaflet with OpenStreetMap tiles (react-leaflet), Dexie (IndexedDB), lucide icons and vite-plugin-pwa. The Google integration uses the Places library of the Maps JavaScript API (`src/lib/google.ts`).

Project layout:

```
src/
  App.tsx                 home screen: tabs, filters, list/map, dialogs
  db.ts                   IndexedDB schema and data operations
  types.ts                Restaurant, Visit, Dish and Photo types
  components/             UI (restaurant page, visit and dish forms, map, export…)
  lib/                    export (CSV/KML), backup, Google and OpenStreetMap search, helpers
```

## Deploying (GitHub Pages)

`.github/workflows/deploy.yml` runs the tests on every push. Pushes to the repository's default branch are also published to GitHub Pages, at `https://jphiggins6-ops.github.io/Restaurant-tracker/`.

One-time setup:

1. GitHub Pages needs a **public** repository, unless you have GitHub Pro. To make it public: **Settings → General → Danger Zone → Change visibility → Public**. Only the app's code becomes public. Your restaurants, notes and photos are stored on your own devices and are never in this repository.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Run the workflow again: **Actions → Test and deploy to GitHub Pages → Run workflow**. Or just push a change.

The build uses relative paths, so the same `dist/` folder also works on Netlify, Vercel, Cloudflare Pages or any static host.
