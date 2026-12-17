import { defineConfig } from 'vite';

// In dev, proxy the SpacetimeDB API so the client always talks to its own origin (same as in Docker/AWS).
export default defineConfig({
  build: { chunkSizeWarningLimit: 1000 }, // three.js alone is ~600 kB
  server: {
    proxy: {
      '/v1': { target: process.env.SPACETIME_URL ?? 'http://localhost:3000', ws: true, changeOrigin: true },
    },
  },
});
