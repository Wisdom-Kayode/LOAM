import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'LOAM_')
  return {
    define: {
      __LOAM_CONTACT_EMAIL__: JSON.stringify(env.LOAM_CONTACT_EMAIL || ''),
      __LOAM_TURNSTILE_SITE_KEY__: JSON.stringify(env.LOAM_TURNSTILE_SITE_KEY || ''),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'loam-offline',
        apply: 'build',
        generateBundle: {
          order: 'post',
          handler(_options, bundle) {
            const assets = Object.keys(bundle).filter((name) => name.startsWith('assets/')).sort()
            const files = ['./', './index.html', './favicon.svg', './manifest.webmanifest',
              './logos/loam-mark-light.svg', './logos/loam-mark-dark.svg',
              './logos/loam-wordmark-light.svg', './logos/loam-wordmark-dark.svg', ...assets.map((name) => `./${name}`)]
            const worker = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
            this.emitFile({
              type: 'asset',
              fileName: 'sw.js',
              source: worker.replace('/* precache */ []', JSON.stringify(files)),
            })
          },
        },
      },
    ],
    server: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
    },
  }
})
