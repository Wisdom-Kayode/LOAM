import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'LOAM_')
  return {
    build: {
      rollupOptions: {
        input: {
          index: fileURLToPath(new URL('./index.html', import.meta.url)),
          'dictation-preview': fileURLToPath(new URL('./dictation-preview.html', import.meta.url)),
        },
      },
    },
    define: {
      __LOAM_CONTACT_EMAIL__: JSON.stringify(env.LOAM_CONTACT_EMAIL || ''),
      __LOAM_TURNSTILE_SITE_KEY__: JSON.stringify(env.LOAM_TURNSTILE_SITE_KEY || ''),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'loam-startup-styles',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            const css = readFileSync(new URL('./src/padi-loading.css', import.meta.url), 'utf8')
            return html.replace('<!-- padi-loading-styles -->', () => '<style>' + css + '</style>')
          },
        },
      },
      {
        name: 'loam-offline',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html) {
            // Keep the inline splash and recovery usable while the app CSS downloads.
            return html.replace('<script src="/boot.js" async></script>', () =>
              '<script>' + readFileSync(new URL('./public/boot.js', import.meta.url), 'utf8') + '</script>')
              .replace(/<link rel="stylesheet" crossorigin href="([^"]+\.css)">/g,
                `<link rel="preload" as="style" crossorigin href="$1"><link rel="stylesheet" data-app-css media="print" crossorigin href="$1" onload="this.media='all'" onerror="this.dataset.failed='true'">`)
          },
        },
        generateBundle: {
          order: 'post',
          handler(_options, bundle) {
            const assets = Object.keys(bundle).filter((name) => name.startsWith('assets/')).sort()
            const html = String(bundle['index.html'].source)
            const core = ['./index.html', ...assets.filter(name => html.includes('/'+name)).map(name => './'+name)]
            if (!core.some(file=>file.endsWith('.js')) || !core.some(file=>file.endsWith('.css'))) throw Error('Missing offline entry assets')
            const files = ['./index.html', './speech-capture.js', './favicon.svg', './loam-assistant.svg', './manifest.webmanifest',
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
              source: worker.replace('/* precache */ []', JSON.stringify(files)).replace('/* core */ []', JSON.stringify(core)).replace('/* version */', version.digest('hex')),
            })
          },
        },
      },
    ],
    server: {
      // Windows native file watches can throw EBUSY while OneDrive syncs assets.
      watch: process.platform === 'win32' && /[\\/]OneDrive(?: - [^\\/]+)?[\\/]/i.test(process.cwd())
        ? { usePolling: true, interval: 350, ignored: ['**/test-results/**', '**/dist/**', '**/output/**'] } : undefined,
      host: 'localhost',
      port: 5173,
      strictPort: true,
    },
  }
})
