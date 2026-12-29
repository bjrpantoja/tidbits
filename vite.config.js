import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  define: {
    // Shown on the More screen. It also makes every build differ, so each deploy offers a Reload.
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      // Ask before swapping in a new version, so a half-typed moment is never lost to a reload.
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        name: 'Tidbits',
        short_name: 'Tidbits',
        description: 'Little notes, kept safe.',
        theme_color: '#23233a',
        background_color: '#23233a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        // Long-press the app icon. TimelineView opens the sheet when it sees ?new.
        shortcuts: [
          {
            name: 'New moment',
            url: '/?new=1',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Fonts: only the Latin subsets are needed offline; the others still load when online.
        globPatterns: ['**/*.{js,css,html,ico,png,svg}', '**/*-latin-{wght,full}-*.woff2'],
        navigateFallback: 'index.html',
        // Firebase Auth's sign-in helper pages live under /__/ and must always hit the network.
        navigateFallbackDenylist: [/^\/__\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
