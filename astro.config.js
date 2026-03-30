// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

import cloudflare from '@astrojs/cloudflare';

import react from '@astrojs/react';

import svelte from '@astrojs/svelte';

// https://astro.build/config
const srcDir = fileURLToPath(new URL('./src', import.meta.url));

// Configurable base path - defaults to /lucid
const basePath = process.env.LUCID_BASE_PATH || '/lucid';

export default defineConfig({
  adapter: cloudflare({
    // Explicitly enable KV bindings
    mode: 'advanced',
    functionPerRoute: false,
    platformProxy: {
      enabled: true,
    }
  }),
  integrations: [react(), svelte()],
  vite: {
    resolve: {
      alias: {
        '@': srcDir,
        '~': srcDir,
        // Use react-dom/server.edge instead of react-dom/server.browser for React 19.
        // Without this, MessageChannel from node:worker_threads needs to be polyfilled.
        ...(import.meta.env.PROD ? {
          "react-dom/server": "react-dom/server.edge",
        } : {}),
      },
    },
  },
  base: basePath,
  build: {
    assetsPrefix: basePath,
  },
  trailingSlash: 'ignore',
  output: 'server',
  server: {
    port: 4321,
    host: true
  }
});
