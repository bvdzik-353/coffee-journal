# Coffee Journal

A local-first coffee brewing journal built with React, TypeScript, and Vite. Brew logs, beans, and saved grinders are stored in the browser using IndexedDB.

## Features

- Centered Home screen with separate Beans, Grinders, Brew, and Recipes sections
- Brew timer with recipe scaling and grind-setting notes
- Coffee bean and grinder catalogs; create and edit custom recipes
- Brew journal and local JSON backup/restore
- Installable Progressive Web App

## Development

Requirements: Node.js 22 or newer.

```bash
npm ci
npm run dev
```

Vite prints the local browser URL after the server starts.

## Checks

```bash
npm test
npm run lint
npm run build
```

## Install the app

The published app is hosted on [GitHub Pages](https://bvdzik-353.github.io/coffee-journal/). Once the Pages deployment has completed, open the site in a supported browser and use its **Install app** option. The app uses browser-local storage; export a JSON backup before clearing site data or changing browsers.

## Deployment

Pushing to `main` runs the GitHub Actions workflow that builds and deploys the site to GitHub Pages.
