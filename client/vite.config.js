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

export const PWA_MANIFEST = {
  name: '2027 Life-OS',
  short_name: 'Life-OS',
  description: 'Private planner for 2027: Ick List, Vision Board, Tasks, Board, and Money.',
  theme_color: '#14213D',
  background_color: '#F7F9FC',
  display: 'standalone',
  display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
  start_url: '/today',
  scope: '/',
  icons: [
    {
      src: '/icons/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'Today',
      short_name: 'Today',
      description: 'Open your daily Life-OS overview',
      url: '/today',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Morning Brief',
      short_name: 'Brief',
      description: 'Read your daily 3–4 story Morning Brief',
      url: '/morning-brief',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Tasks',
      short_name: 'Tasks',
      description: 'Jump straight to your tasks list',
      url: '/tasks',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Kanban Board',
      short_name: 'Board',
      description: 'Manage To Do, In Progress, and Done cards',
      url: '/board',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
  share_target: {
    action: '/money?share=1',
    method: 'POST',
    enctype: 'multipart/form-data',
    params: {
      title: 'title',
      text: 'text',
      url: 'url',
      files: [
        {
          name: 'media',
          accept: ['image/*'],
        },
      ],
    },
  },
};

export default defineConfig({
  define: {
    'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(readRootTurnstileSiteKey()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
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
      manifest: PWA_MANIFEST,
      workbox: {
        importScripts: ['/sw-share-target.js'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        globIgnores: [
          '**/node_modules/**/*',
          'sw.js',
          'workbox-*.js',
          '**/xlsx-*.js',
          '**/pdf-*.js',
          '**/pdf.worker*.js',
          '**/pdf.worker*.mjs',
          '**/tesseract*',
        ],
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
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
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
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-ui',
              test: /[\\/]node_modules[\\/](@radix-ui|vaul|motion|framer-motion|sonner|lucide-react|react-day-picker|date-fns)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-forms-data',
              test: /[\\/]node_modules[\\/](zod|react-hook-form|@hookform|clsx|tailwind-merge|class-variance-authority)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-dnd',
              test: /[\\/]node_modules[\\/]@dnd-kit[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
