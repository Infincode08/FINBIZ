import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the built files load from inside the Capacitor app. In dev, /api and /pay go to the local backend.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { proxy: { '/api': 'http://localhost:4000', '/pay': 'http://localhost:4000' } },
})
