import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the built files load from inside the Capacitor app. In dev, /api and /pay go to the local backend.
export default defineConfig({
  plugins: [react()],
  base: './',
  // The demo reuses the server's own bill arithmetic (backend/src/bill.ts), so dev may read one folder up.
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://localhost:4000', '/pay': 'http://localhost:4000' } },
})
