import { readFileSync, writeFileSync } from 'node:fs'

const configured = process.env.VITE_SUPABASE_URL
let connections = ''
if (configured) {
  const api = new URL(configured)
  if (!['https:', 'http:'].includes(api.protocol) || api.username || api.password ||
      api.href !== api.origin + '/' || !/^[\w.:[\]-]+$/.test(api.host) ||
      (api.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(api.hostname))) {
    throw new Error('VITE_SUPABASE_URL must be an HTTPS origin or a local HTTP origin.')
  }
  const socket = new URL(api)
  socket.protocol = api.protocol === 'https:' ? 'wss:' : 'ws:'
  connections = ' ' + api.origin + ' ' + socket.origin
}
const config = readFileSync('nginx.conf', 'utf8').replace("connect-src 'self'", "connect-src 'self'" + connections)
writeFileSync('nginx.conf', config)
