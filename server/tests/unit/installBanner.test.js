import { describe, expect, it } from 'vitest';
import { isStandaloneMode, resolveInstallBanner } from '../../../client/src/lib/installBanner.js';

describe('device-aware PWA install banner helper', () => {
  it('detects standalone mode via display-mode media query or navigator.standalone', () => {
    expect(isStandaloneMode(undefined)).toBe(false);
    expect(
      isStandaloneMode({
        matchMedia: () => ({ matches: true }),
        navigator: { standalone: false },
      }),
    ).toBe(true);
    expect(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: true },
      }),
    ).toBe(true);
    expect(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: false },
      }),
    ).toBe(false);
  });

  it('resolves exact copy for iPhone and iPad Safari (including desktop-mode iPad)', () => {
    const iphoneUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
    expect(
      resolveInstallBanner({ userAgent: iphoneUa, platform: 'iPhone', maxTouchPoints: 5 }),
    ).toEqual({
      target: 'ios',
      icon: 'phone',
      title: 'Add to Home Screen',
      text: 'Tap Share (□↑) in Safari, then tap “Add to Home Screen” to launch Life-OS full-screen.',
    });

    const ipadDesktopUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
    expect(
      resolveInstallBanner({ userAgent: ipadDesktopUa, platform: 'MacIntel', maxTouchPoints: 5 }),
    ).toEqual({
      target: 'ios',
      icon: 'phone',
      title: 'Add to Home Screen',
      text: 'Tap Share (□↑) in Safari, then tap “Add to Home Screen” to launch Life-OS full-screen.',
    });
  });

  it('resolves exact copy for Android Chrome and Edge', () => {
    const androidChrome =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(
      resolveInstallBanner({
        userAgent: androidChrome,
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      }),
    ).toEqual({
      target: 'android',
      icon: 'phone',
      title: 'Install Life-OS App',
      text: 'Tap the menu (⋮) in the top-right corner, then tap “Install app” or “Add to Home screen”.',
    });

    const androidEdge =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0';
    expect(resolveInstallBanner({ userAgent: androidEdge })).toMatchObject({
      target: 'android',
      icon: 'phone',
      title: 'Install Life-OS App',
    });
  });

  it('distinguishes Mac Safari from Mac Chrome/Edge and resolves Desktop Chrome/Edge', () => {
    const macSafari =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
    expect(
      resolveInstallBanner({ userAgent: macSafari, platform: 'MacIntel', maxTouchPoints: 0 }),
    ).toEqual({
      target: 'mac-safari',
      icon: 'desktop',
      title: 'Add Life-OS to Dock',
      text: 'Click File in the top menu bar, then choose “Add to Dock”.',
    });

    const macChrome =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(
      resolveInstallBanner({ userAgent: macChrome, platform: 'MacIntel', maxTouchPoints: 0 }),
    ).toEqual({
      target: 'desktop',
      icon: 'desktop',
      title: 'Install Life-OS',
      text: 'Click the Install icon on the right side of the address bar to use Life-OS as an app.',
    });

    const winEdge =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    expect(
      resolveInstallBanner({ userAgent: winEdge, platform: 'Win32', maxTouchPoints: 0 }),
    ).toEqual({
      target: 'desktop',
      icon: 'desktop',
      title: 'Install Life-OS',
      text: 'Click the Install icon on the right side of the address bar to use Life-OS as an app.',
    });
  });
});
