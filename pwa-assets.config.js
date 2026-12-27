import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Generates the app icons in public/ from public/logo.svg: `npx pwa-assets-generator`
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#23233a' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#23233a' } },
  },
  images: ['public/logo.svg'],
})
