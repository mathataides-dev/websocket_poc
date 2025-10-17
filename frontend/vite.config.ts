import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.VITE_PORT) || 5173, // Get port from .env or fallback to 5173
    // host: true, // Uncomment to allow external connections
    // open: true, // Uncomment to automatically open browser
  },
})
