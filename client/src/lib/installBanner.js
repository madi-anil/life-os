export const INSTALL_DISMISSED_KEY = 'life-os-ios-a2hs-dismissed';

/**
 * Returns true when Life-OS is already running in installed / standalone PWA mode.
 */
export function isStandaloneMode(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return false;
  const mediaStandalone = Boolean(win.matchMedia?.('(display-mode: standalone)')?.matches);
  const iosStandalone = win.navigator?.standalone === true;
  return mediaStandalone || iosStandalone;
}

/**
 * Resolves device-aware install banner copy and icon type from browser metadata.
 */
export function resolveInstallBanner({ userAgent = '', platform = '', maxTouchPoints = 0 } = {}) {
  const ua = String(userAgent || '');
  const plat = String(platform || '');

  // Catch iPhones, iPads, and iPadOS Safari desktop-mode (MacIntel + multi-touch).
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (plat === 'MacIntel' && Number(maxTouchPoints) > 1);
  if (isIOS) {
    return {
      target: 'ios',
      icon: 'phone',
      title: 'Add to Home Screen',
      text: 'Tap Share (□↑) in Safari, then tap “Add to Home Screen” to launch Life-OS full-screen.',
    };
  }

  if (/Android/i.test(ua)) {
    return {
      target: 'android',
      icon: 'phone',
      title: 'Install Life-OS App',
      text: 'Tap the menu (⋮) in the top-right corner, then tap “Install app” or “Add to Home screen”.',
    };
  }

  const isMac = /Macintosh|Mac OS X/i.test(ua) || plat.toLowerCase().includes('mac');
  const isNonSafariEngine = /Chrome|Chromium|CriOS|Edg|EdgA|EdgiOS|OPR|Firefox|FxiOS/i.test(ua);
  if (isMac && /Safari/i.test(ua) && !isNonSafariEngine) {
    return {
      target: 'mac-safari',
      icon: 'desktop',
      title: 'Add Life-OS to Dock',
      text: 'Click File in the top menu bar, then choose “Add to Dock”.',
    };
  }

  return {
    target: 'desktop',
    icon: 'desktop',
    title: 'Install Life-OS',
    text: 'Click the Install icon on the right side of the address bar to use Life-OS as an app.',
  };
}

let captured = false;
let deferredPrompt = null;
let installedEventSeen = false;
const listeners = new Set();

function notifyInstallListeners() {
  for (const listener of listeners) listener();
}

export function initInstallPromptCapture() {
  if (captured || typeof window === 'undefined') return;
  captured = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedEventSeen = true;
    notifyInstallListeners();
  });

  const mq = window.matchMedia?.('(display-mode: standalone)');
  if (mq?.addEventListener) {
    mq.addEventListener('change', notifyInstallListeners);
  }
}

export function subscribeInstallState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getInstallRuntimeState() {
  const isStandalone = installedEventSeen || isStandaloneMode();
  const canPrompt = Boolean(deferredPrompt);
  const banner =
    typeof navigator !== 'undefined'
      ? resolveInstallBanner({
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          maxTouchPoints: navigator.maxTouchPoints,
        })
      : resolveInstallBanner();
  return { isStandalone, canPrompt, banner };
}

export async function triggerDeferredInstall() {
  const promptEvent = deferredPrompt;
  if (!promptEvent || typeof promptEvent.prompt !== 'function') {
    return { outcome: 'unavailable' };
  }
  deferredPrompt = null;
  notifyInstallListeners();

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice?.outcome === 'accepted') {
      installedEventSeen = true;
      notifyInstallListeners();
    }
    return { outcome: choice?.outcome || 'dismissed' };
  } catch {
    return { outcome: 'dismissed' };
  }
}
