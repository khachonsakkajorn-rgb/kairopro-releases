import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { marketApiPlugin } from './server/marketApi';

export default defineConfig({
  plugins: [react(), tailwindcss(), marketApiPlugin()],
  server: {
    watch: {
      ignored: ['**/.universe-cache.json', '**/tsconfig.tsbuildinfo', '**/server/**'],
    },
  },
});
