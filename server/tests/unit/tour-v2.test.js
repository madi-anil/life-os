import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CURRENT_TOUR_VERSION,
  REPLAY_TOUR_EVENT,
  SEEN_TOUR_VERSION_KEY,
  TOUR_STEPS,
  WELCOME_DISMISSED_KEY,
  getVisibleTourSteps,
  getWelcomeDismissed,
  setWelcomeDismissed,
} from '../../../client/src/lib/tour.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

describe('Tour v2 — 10-step guided tour and Welcome Notice', () => {
  it('defines 10 v1.0 steps with expected routes, safe links, non-empty quickTips, and 40-60 word clean copy', () => {
    expect(CURRENT_TOUR_VERSION).toBe('1.0');
    expect(SEEN_TOUR_VERSION_KEY).toBe('life-os-seen-tour-version');
    expect(REPLAY_TOUR_EVENT).toBe('life-os-replay-tour');
    expect(TOUR_STEPS).toHaveLength(10);

    const expectedRoutes = [
      '/today',
      '/tasks',
      '/board',
      '/icks',
      '/money',
      '/wardrobe',
      '/diary',
      '/vision',
      '/settings',
      '/moderator',
    ];
    expect(TOUR_STEPS.map((s) => s.route)).toEqual(expectedRoutes);

    const forbiddenPatterns = [
      /VITE_/i,
      /\.env\b/i,
      /GEMINI_API_KEY/,
      /DATABASE_URL/,
      /local-fallback/,
    ];
    const unsafeRoutePatterns = [/javascript:/i, /http:/i, /https:/i, /\.\./];

    for (const step of TOUR_STEPS) {
      expect(step.id).toBeTruthy();
      expect(step.versionAdded).toBe('1.0');
      expect(typeof step.title).toBe('string');
      expect(step.title.trim().length).toBeGreaterThan(0);

      expect(typeof step.quickTip).toBe('string');
      expect(step.quickTip.trim().length).toBeGreaterThan(0);

      expect(typeof step.route).toBe('string');
      expect(step.route.startsWith('/')).toBe(true);
      for (const unsafe of unsafeRoutePatterns) {
        expect(step.route).not.toMatch(unsafe);
      }

      const words = step.description.trim().split(/\s+/).filter(Boolean);
      expect(
        words.length,
        `Step "${step.id}" has ${words.length} words (expected 40-60)`,
      ).toBeGreaterThanOrEqual(40);
      expect(
        words.length,
        `Step "${step.id}" has ${words.length} words (expected 40-60)`,
      ).toBeLessThanOrEqual(60);

      for (const pattern of forbiddenPatterns) {
        expect(step.title).not.toMatch(pattern);
        expect(step.description).not.toMatch(pattern);
        expect(step.quickTip).not.toMatch(pattern);
      }
    }

    const adminSteps = TOUR_STEPS.filter((s) => s.adminOnly);
    expect(adminSteps).toHaveLength(1);
    expect(adminSteps[0].route).toBe('/moderator');
  });

  it('filters moderator step for non-admins and resolves custom admin_portal_path for admins', () => {
    for (const nonAdmin of [null, undefined, {}, { role: 'member' }]) {
      const visible = getVisibleTourSteps(nonAdmin);
      expect(visible).toHaveLength(9);
      expect(visible.some((s) => s.adminOnly)).toBe(false);
      expect(visible.some((s) => s.route === '/moderator')).toBe(false);
    }

    const defaultAdminSteps = getVisibleTourSteps({ role: 'admin' });
    expect(defaultAdminSteps).toHaveLength(10);
    expect(defaultAdminSteps[9].route).toBe('/moderator');

    const customAdminSteps = getVisibleTourSteps({
      role: 'admin',
      admin_portal_path: '/custom-mod-portal',
    });
    expect(customAdminSteps).toHaveLength(10);
    expect(customAdminSteps[9].route).toBe('/custom-mod-portal');

    const unsafeAdminSteps = getVisibleTourSteps({
      role: 'admin',
      admin_portal_path: 'javascript:alert(1)',
    });
    expect(unsafeAdminSteps).toHaveLength(10);
    expect(unsafeAdminSteps[9].route).toBe('/moderator');

    // Does not mutate frozen base step route
    expect(TOUR_STEPS[9].route).toBe('/moderator');
  });

  it('persists welcome dismissed state safely even when storage is missing or throws', () => {
    expect(WELCOME_DISMISSED_KEY).toBe('life-os-welcome-dismissed');
    expect(getWelcomeDismissed(null)).toBe(false);

    const store = createMemoryStorage();
    expect(getWelcomeDismissed(store)).toBe(false);
    expect(setWelcomeDismissed(true, store)).toBe(true);
    expect(getWelcomeDismissed(store)).toBe(true);
    expect(setWelcomeDismissed(false, store)).toBe(false);
    expect(getWelcomeDismissed(store)).toBe(false);

    const throwingStore = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(getWelcomeDismissed(throwingStore)).toBe(false);
    expect(setWelcomeDismissed(true, throwingStore)).toBe(true);
  });

  it('enforces WelcomeNotice, TourOverlay, and logout cleanup contracts', () => {
    const repoRoot = resolve(import.meta.dirname, '../../..');

    const welcomeSource = readFileSync(
      resolve(repoRoot, 'client/src/components/WelcomeNotice.jsx'),
      'utf8',
    );
    expect(welcomeSource).toContain('data-testid="welcome-notice"');
    expect(welcomeSource).toContain('Circle Vault is browser-side end-to-end encrypted.');
    expect(welcomeSource).toContain(
      'Personal logs, diary entries, wardrobe, and money are private to your account',
    );
    expect(welcomeSource).toContain('free-tier Postgres over TLS');
    expect(welcomeSource).toContain('Optional AI actions run only when you explicitly click.');
    expect(welcomeSource).toContain('pointer-events-none');
    expect(welcomeSource).toContain('pointer-events-auto');
    expect(welcomeSource).toContain('Start Tour');
    expect(welcomeSource).toContain('Dismiss');

    const overlaySource = readFileSync(
      resolve(repoRoot, 'client/src/components/TourOverlay.jsx'),
      'utf8',
    );
    expect(overlaySource).toContain('data-testid="onboarding-tour"');
    expect(overlaySource).toContain('getVisibleTourSteps');
    expect(overlaySource).toContain('REPLAY_TOUR_EVENT');
    expect(overlaySource).toContain('Quick tip:');
    expect(overlaySource).toContain('Open Page');
    expect(overlaySource).toContain('WelcomeNotice');

    const useAuthSource = readFileSync(resolve(repoRoot, 'client/src/hooks/useAuth.js'), 'utf8');
    expect(useAuthSource).toContain('WELCOME_DISMISSED_KEY');
    expect(useAuthSource).toContain('SEEN_TOUR_VERSION_KEY');
  });
});
