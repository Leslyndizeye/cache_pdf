import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/login': 'http://127.0.0.1:8000',
      '/logout': 'http://127.0.0.1:8000',
      '/me': 'http://127.0.0.1:8000',
      '/status': 'http://127.0.0.1:8000',
      '/documents': 'http://127.0.0.1:8000',
      '/search': 'http://127.0.0.1:8000',
      '/upload': 'http://127.0.0.1:8000',
      '/file': 'http://127.0.0.1:8000',
      '/review': 'http://127.0.0.1:8000',
    },
  },
})
