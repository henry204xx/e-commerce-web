import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    hmr: false,
    proxy: {
      '/api': {
        target: 'http://nginx',
        changeOrigin: true,
      },
      '/ws': {
        target: 'http://nginx',
        ws: true,
        changeOrigin: true,
      }
    }
  }
})
