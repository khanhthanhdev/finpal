import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same origin for the browser, so the session cookie needs no CORS setup.
    proxy: { '/api': process.env.H4B_API_URL ?? 'http://localhost:8000' },
  },
});
