import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import http from 'http'

// Intercepts GET /novivo-genesis-health and probes the backend from Node.js.
// The browser calls localhost:5174/novivo-genesis-health (always succeeds) and
// never makes a direct TCP connection to port 8001, eliminating
// ERR_CONNECTION_REFUSED from the browser console.
function backendHealthPlugin() {
  const healthMiddleware = (req, res) => {
    let sent = false
    const send = (online) => {
      if (sent) return
      sent = true
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ online }))
    }
    const probe = http.get('http://127.0.0.1:8001/health', { timeout: 2000 }, () => send(true))
    probe.on('error', () => send(false))
    probe.on('timeout', () => { probe.destroy(); send(false) })
  }
  return {
    name: 'backend-health-probe',
    configureServer(server) {
      server.middlewares.use('/novivo-genesis-health', healthMiddleware)
    },
    // bao-mat-20261104: production is served by `vite preview` (built dist/), which
    // inherits server.proxy + server.allowedHosts but not configureServer hooks.
    configurePreviewServer(server) {
      server.middlewares.use('/novivo-genesis-health', healthMiddleware)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), backendHealthPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    host: '127.0.0.1',
    allowedHosts: ['genesis.novivo.net', 'localhost', '127.0.0.1'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
      '/novivo-genesis-api': {
        target: 'https://api.novivo.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/novivo-genesis-api/, '/api'),
      },
    },
  },
})
