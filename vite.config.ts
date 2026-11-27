import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/coffee-journal/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons.svg'],
      manifest: {
        name: 'Coffee Journal',
        short_name: 'CoffeeJournal',
        description: 'Local-first pour-over timer, beans catalog, and brew journal.',
        theme_color: '#7c4a2d',
        background_color: '#161311',
        display: 'standalone',
        start_url: '/coffee-journal/',
        scope: '/coffee-journal/',
        icons: [
          {
            src: 'icons.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
});