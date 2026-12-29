import { describe, expect, it } from 'vitest';
import { buildMorningBriefAppsScript } from '../../../client/src/lib/appsScriptTemplate.js';
import {
  clearWorkspaceSession,
  getWorkspaceAuthState,
} from '../../../client/src/lib/workspaceClient.js';

describe('Reference Merge Phase 6 — Apps Script B4 & Workspace client', () => {
  it('generates a zero-secret Apps Script honoring calendar, tasks, and hour settings', () => {
    const both = buildMorningBriefAppsScript({
      includeCalendar: true,
      includeTasks: true,
      hour: 6,
    });
    expect(both).toContain('CalendarApp.getDefaultCalendar().getEvents');
    expect(both).toContain('Tasks.Tasks.list');
    expect(both).toContain('.atHour(6)');
    expect(both).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
    expect(both).not.toContain('DATABASE_URL');

    const calOnly = buildMorningBriefAppsScript({
      includeCalendar: true,
      includeTasks: false,
      hour: 7,
    });
    expect(calOnly).toContain('CalendarApp.getDefaultCalendar().getEvents');
    expect(calOnly).toContain('Tasks source disabled by user preference.');
    expect(calOnly).toContain('.atHour(7)');

    const clamped = buildMorningBriefAppsScript({ hour: 99 });
    expect(clamped).toContain('.atHour(23)');
  });

  it('defaults Workspace auth state without hanging on Checking', () => {
    clearWorkspaceSession();
    const state = getWorkspaceAuthState();
    expect(state.isCheckingAuth).toBe(false);
    expect(state.connected).toBe(false);
    expect(state.accessToken).toBeNull();
  });
});
