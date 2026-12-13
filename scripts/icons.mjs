// Regenerates all app icons.
// - favicon + transparent PWA icons from public/favicon.svg (rounded tile)
// - maskable + Apple icons from scripts/icon-full.svg (full square; the phone rounds/masks it)
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'

execFileSync('npx', ['pwa-assets-generator'], { stdio: 'inherit' })

const full = 'scripts/icon-full.svg'
await sharp(full, { density: 300 }).resize(512, 512).png().toFile('public/maskable-icon-512x512.png')
await sharp(full, { density: 300 }).resize(180, 180).flatten({ background: '#ece4ff' }).png().toFile('public/apple-touch-icon-180x180.png')
console.log('✔ maskable and Apple icons rendered from', full)
