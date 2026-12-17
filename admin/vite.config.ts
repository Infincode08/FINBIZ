import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
// In dev, /api goes to the local backend. In production set VITE_API_URL (see .env.example). No secrets belong in this app.
export default defineConfig({ plugins: [react()], base: './', server: { proxy: { '/api': 'http://localhost:4000' } } })
