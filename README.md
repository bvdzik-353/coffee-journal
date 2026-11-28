# Coffee Journal

A local-first coffee brewing journal built with React 19, TypeScript, and Vite. Data is stored in browser IndexedDB and works fully offline; optional Supabase accounts add private cloud sync and moderated public catalogs.

## Features

- Brew journal: log coffee brewing sessions and notes.
- Recipes: built-in defaults plus custom recipes with scaling.
- Coffees and grinders: track coffee beans and grinders, and browse shared community catalogs.
- Brew timer: step-by-step timer with recipe scaling and grind-setting notes.
- Offline-first: IndexedDB is the source of truth; local edits work without network.
- Optional sync and community recipes: private cloud sync via Supabase and moderated public community catalogs.
- Installable Progressive Web App.

## Development

Requirements: Node.js 22 or newer.

```bash
npm install
npm run dev
```

Vite prints the local browser URL after the server starts.

## Checks

```bash
npm test
npm run lint
npm run build
```

## Deployment

Pushing to `main` runs the GitHub Actions workflow that builds and deploys the site to GitHub Pages.

## Install the app

The published app is hosted on [GitHub Pages](https://bvdzik-353.github.io/coffee-journal/). Once the Pages deployment has completed, open the site in a supported browser and use its **Install app** option. The app uses browser-local storage; export a JSON backup before clearing site data or changing browsers.
