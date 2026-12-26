import { describe, expect, it } from 'vitest';
import {
  NAV_COLLAPSED_KEY,
  getNavCollapsed,
  setNavCollapsed,
} from '../../../client/src/lib/navPrefs.js';
import {
  CURRENT_TOUR_VERSION,
  SEEN_TOUR_VERSION_KEY,
  TOUR_STEPS,
  compareTourVersions,
  getSeenTourVersion,
  resolveTourPlan,
  setSeenTourVersion,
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

describe('Phase 1 navigation collapse preferences helper', () => {
  it('defaults to expanded (false) and reads persisted collapsed state', () => {
    expect(NAV_COLLAPSED_KEY).toBe('life-os-nav-collapsed');
    expect(getNavCollapsed(null)).toBe(false);
    expect(getNavCollapsed(createMemoryStorage())).toBe(false);
    expect(getNavCollapsed(createMemoryStorage({ [NAV_COLLAPSED_KEY]: 'false' }))).toBe(false);
    expect(getNavCollapsed(createMemoryStorage({ [NAV_COLLAPSED_KEY]: 'true' }))).toBe(true);
  });

  it('writes collapsed state safely even if storage throws', () => {
    const store = createMemoryStorage();
    expect(setNavCollapsed(true, store)).toBe(true);
    expect(getNavCollapsed(store)).toBe(true);
    expect(setNavCollapsed(false, store)).toBe(false);
    expect(getNavCollapsed(store)).toBe(false);

    const throwingStore = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(getNavCollapsed(throwingStore)).toBe(false);
    expect(setNavCollapsed(true, throwingStore)).toBe(true);
  });
});

describe('Phase 1 versioned onboarding and whats-new tour helper', () => {
  it('defines version 1.0 starter tour metadata and safe storage wrappers', () => {
    expect(CURRENT_TOUR_VERSION).toBe('1.0');
    expect(SEEN_TOUR_VERSION_KEY).toBe('life-os-seen-tour-version');
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(4);
    for (const step of TOUR_STEPS) {
      expect(step.id).toBeTruthy();
      expect(step.versionAdded).toBe('1.0');
      expect(step.title).toBeTruthy();
      expect(step.description).toBeTruthy();
    }

    const store = createMemoryStorage();
    expect(getSeenTourVersion(store)).toBeNull();
    setSeenTourVersion('1.0', store);
    expect(getSeenTourVersion(store)).toBe('1.0');
  });

  it('compares dotted version numbers cleanly', () => {
    expect(compareTourVersions('1.0', '1.0')).toBe(0);
    expect(compareTourVersions('1.1', '1.0')).toBeGreaterThan(0);
    expect(compareTourVersions('1.10', '1.2')).toBeGreaterThan(0);
    expect(compareTourVersions('2.0', '1.9')).toBeGreaterThan(0);
    expect(compareTourVersions('0.9', '1.0')).toBeLessThan(0);
  });

  it('returns onboarding on first visit, skips when up-to-date, and shows delta steps on upgrade', () => {
    const sampleSteps = [
      { id: 'intro', versionAdded: '1.0', title: 'Welcome', description: 'Base step' },
      { id: 'new', versionAdded: '1.1', title: 'New feature', description: 'Delta step' },
    ];

    const firstVisit = resolveTourPlan(null, '1.1', sampleSteps);
    expect(firstVisit).toEqual({
      shouldShow: true,
      mode: 'onboarding',
      steps: sampleSteps,
    });

    const alreadySeen = resolveTourPlan('1.1', '1.1', sampleSteps);
    expect(alreadySeen).toEqual({
      shouldShow: false,
      mode: 'none',
      steps: [],
    });

    const upgradeVisit = resolveTourPlan('1.0', '1.1', sampleSteps);
    expect(upgradeVisit).toEqual({
      shouldShow: true,
      mode: 'whats_new',
      steps: [sampleSteps[1]],
    });
  });
});
