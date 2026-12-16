import { createHash } from 'node:crypto'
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
            const files = ['./', './index.html', './boot.js', './favicon.svg', './loam-assistant.svg', './manifest.webmanifest',
              './logos/loam-180.png', './logos/loam-192.png', './logos/loam-512.png',
              './logos/loam-icon-light.svg', './logos/loam-icon-dark.svg',
              './logos/loam-wordmark-light.svg', './logos/loam-wordmark-dark.svg', ...assets.map((name) => `./${name}`)]
            const worker = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
            const version = createHash('sha256').update(worker).update(JSON.stringify(assets))
            for (const file of files) {
              if (file === './' || file.startsWith('./assets/')) continue
              version.update(file === './index.html' ? String(bundle['index.html'].source)
                : readFileSync(new URL('./public/' + file.slice(2), import.meta.url)))
            }
            this.emitFile({
              type: 'asset',
              fileName: 'sw.js',
              source: worker.replace('/* precache */ []', JSON.stringify(files)).replace('/* version */', version.digest('hex')),
            })
          },
        },
      },
    ],
    server: {
      // Windows native file watches can throw EBUSY while OneDrive syncs assets.
      watch: process.platform === 'win32' && /[\\/]OneDrive(?: - [^\\/]+)?[\\/]/i.test(process.cwd())
        ? { usePolling: true, interval: 350, ignored: ['**/test-results/**', '**/dist/**'] } : undefined,
      host: 'localhost',
      port: 5173,
      strictPort: true,
    },
  }
})
