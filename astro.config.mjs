// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://zephyrconsulting.co.za',
  vite: {
    // three.js is a single lazy chunk (~146 KB gz) loaded after first paint — expected.
    build: { chunkSizeWarningLimit: 700 },
  },
});
