import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        importScripts: ['push-handler.js'],
      },
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Purple Corn',
        short_name: 'Purple Corn',
        description: 'Self-care companion for hard moments, with a support buddy.',
        theme_color: '#7c4dff',
        background_color: '#f7f3ff',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        // Android: Spotify's Share menu can send a song straight to the installed app.
        share_target: {
          action: '/share-song',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
        // Long-press the app icon (Android, desktop): log your mood in one tap.
        shortcuts: [
          { name: '😄 Really good', short_name: 'Really good', url: '/quick-check-in?score=92', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: '🙂 Okay', short_name: 'Okay', url: '/quick-check-in?score=65', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: '😟 Having a hard time', short_name: 'Hard time', url: '/quick-check-in?score=25', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: '😢 Really struggling', short_name: 'Struggling', url: '/quick-check-in?score=8', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
