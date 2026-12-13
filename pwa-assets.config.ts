import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Maskable and Apple icons are re-rendered afterwards from scripts/icon-full.svg
// (see scripts/icons.mjs), because phones round or mask those themselves.
export default defineConfig({
  preset: minimal2023Preset,
  images: ['public/favicon.svg'],
})
