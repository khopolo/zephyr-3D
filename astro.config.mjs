// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://zephyrconsulting.co.za',
  vite: {
    // three.js is a single lazy chunk (~146 KB gz) loaded after first paint — expected.
    // assetsInlineLimit 0: scripts are always separate files, never inline in the page, so the
    // Content-Security-Policy (vercel.json) can allow only our own scripts ('self', no 'unsafe-inline').
    build: { chunkSizeWarningLimit: 700, assetsInlineLimit: 0 },
  },
});
