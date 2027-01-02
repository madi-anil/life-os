import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import './index.css';

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { useIsDesktop } from './hooks/useMediaQuery.js';
import { initInstallPromptCapture } from './lib/installBanner.js';
import { CircleVaultProvider } from './hooks/useCircleVault.jsx';
import App from './App.jsx';

initInstallPromptCapture();

window.addEventListener('vite:preloadError', (event) => {
  const key = 'life-os:preload-reloaded';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    event.preventDefault();
    const cleanup = [];
    if ('serviceWorker' in navigator) {
      cleanup.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {}),
      );
    }
    if ('caches' in window) {
      cleanup.push(
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {}),
      );
    }
    Promise.allSettled(cleanup).finally(() => {
      window.location.reload();
    });
  }
});

window.addEventListener('load', () => {
  try {
    sessionStorage.removeItem('life-os:preload-reloaded');
  } catch {
    // Ignore storage errors in restricted contexts.
  }
});

function ResponsiveToaster() {
  const isDesktop = useIsDesktop();
  return (
    <Toaster
      position={isDesktop ? 'bottom-right' : 'top-center'}
      toastOptions={{
        style: {
          background: 'var(--surface)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
        },
      }}
    />
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <CircleVaultProvider>
            <App />
            <ResponsiveToaster />
          </CircleVaultProvider>
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  </React.StrictMode>,
);
