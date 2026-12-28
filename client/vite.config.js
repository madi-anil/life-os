import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export function parseEnvValue(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"')) {
    const match = trimmed.match(/^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/);
    return match ? match[1] : trimmed.slice(1);
  }
  if (trimmed.startsWith("'")) {
    const match = trimmed.match(/^'([^']*)'\s*(?:#.*)?$/);
    return match ? match[1] : trimmed.slice(1);
  }
  return trimmed.replace(/\s+#.*$/, '').trim();
}

export function readRootTurnstileSiteKey(
  envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env'),
  processEnv = process.env,
) {
  if (processEnv.VITE_TURNSTILE_SITE_KEY !== undefined) {
    return processEnv.VITE_TURNSTILE_SITE_KEY;
  }
  if (!fs.existsSync(envPath)) return '';
  let resolved = '';
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?VITE_TURNSTILE_SITE_KEY\s*=\s*(.*)$/);
    if (!match) continue;
    resolved = parseEnvValue(match[1]);
  }
  return resolved;
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(readRootTurnstileSiteKey()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      includeAssets: [
        'icons/icon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        name: '2027 Life-OS',
        short_name: 'Life-OS',
        description: 'Private planner for 2027: Ick List, Vision Board, Tasks, Board, and Money.',
        theme_color: '#14213D',
        background_color: '#F7F9FC',
        display: 'standalone',
        start_url: '/today',
        scope: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api(\/|$)/, /^\/health(\/|$)/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api') || url.pathname.startsWith('/health'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: false,
      },
      '/health': {
        target: 'http://localhost:3000',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
