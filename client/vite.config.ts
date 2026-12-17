import { defineConfig } from 'vite'
import { generate } from '../server/src/map'

// Le navigateur peut rejoindre l'hôte du jeu sans exposer la CLI ou l’API de gestion.
const target = process.env.SPACETIME_URL || 'http://127.0.0.1:3000'
export default defineConfig({
  define: { __DEMO_BOARD__: JSON.stringify(generate(101)) },
  server: {
    host: '127.0.0.1',
    fs: { allow: ['.', '../server/src', '../design'] },
    proxy: {
      '^/v1/database/surge-frontier/subscribe(?:[?]|$)': { target, ws: true },
      '^/v1/identity/websocket-token$': { target },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'], spacetime: ['spacetimedb'] },
      },
    },
  },
})
