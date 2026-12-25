import { useEffect, useRef } from 'react';

const SCRIPT_ID = 'cf-turnstile-script';
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

export function TurnstileWidget({ onToken, resetKey = 0 }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    if (!SITE_KEY) {
      return undefined;
    }

    let cancelled = false;

    function renderWidget() {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current !== null) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors.
        }
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      });
    }

    const handleError = () => onToken('');
    const existing = document.getElementById(SCRIPT_ID);
    let scriptEl = existing;
    if (window.turnstile) {
      renderWidget();
    } else if (existing) {
      existing.addEventListener('load', renderWidget);
      existing.addEventListener('error', handleError);
    } else {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', renderWidget);
      script.addEventListener('error', handleError);
      document.head.appendChild(script);
      scriptEl = script;
    }

    return () => {
      cancelled = true;
      if (scriptEl) {
        scriptEl.removeEventListener('load', renderWidget);
        scriptEl.removeEventListener('error', handleError);
      }
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors.
        }
        widgetIdRef.current = null;
      }
    };
  }, [onToken, resetKey]);

  if (!SITE_KEY) {
    return (
      <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
        Verification widget key (`VITE_TURNSTILE_SITE_KEY`) is not set.
      </p>
    );
  }

  return <div ref={containerRef} className="min-h-[65px]" />;
}
