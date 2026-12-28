const DISMISS_KEY = 'life_os_install_tip_dismissed_v1';
let deferredPrompt = null;
let listenersBound = false;

export function bindInstallPromptListener(onUpdate) {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    onUpdate?.();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    onUpdate?.();
  });
}

export async function triggerInstallPrompt() {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return choice.outcome === 'accepted';
}

export function isStandaloneDisplay() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.navigator?.standalone === true
  );
}

export function isInstallTipDismissed() {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallTip() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(DISMISS_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function detectInstallTip(userAgent, maxTouchPoints = 0, hasPrompt = deferredPrompt !== null) {
  const ua = userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (isIOS) {
    return {
      platform: 'ios',
      title: 'Add Life-OS to your Home Screen',
      steps: 'Open in Safari, tap Share, then choose "Add to Home Screen".',
      canPromptInstall: false,
    };
  }
  if (/Android/i.test(ua)) {
    return {
      platform: 'android',
      title: 'Install Life-OS on Android',
      steps: hasPrompt
        ? 'Tap Install App below for fast full-screen access.'
        : 'Open browser menu (⋮) and choose "Install app" or "Add to Home screen".',
      canPromptInstall: hasPrompt,
    };
  }
  if (/Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua) && /Mac/i.test(ua)) {
    return {
      platform: 'mac-safari',
      title: 'Add Life-OS to your Mac Dock',
      steps: 'In Safari, open File → Add to Dock.',
      canPromptInstall: false,
    };
  }
  return {
    platform: 'desktop',
    title: 'Install Life-OS as a Desktop App',
    steps: hasPrompt
      ? 'Tap Install App below to launch Life-OS in its own window.'
      : 'Use the install icon in your browser address bar (Chrome or Edge).',
    canPromptInstall: hasPrompt,
  };
}
