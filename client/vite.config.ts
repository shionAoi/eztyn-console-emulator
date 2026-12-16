import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep the favicon available as a separate file.
  build: { assetsInlineLimit: (file) => (file.endsWith('.svg') ? false : undefined) },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4057' } },
});
