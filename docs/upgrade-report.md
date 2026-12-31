# 2027 Life-OS Upgrade Report

## Phase 0: fix, secure, restyle, onboard

### Result Table: item | ALREADY FIXED or FIXED NOW | file:line

| Item | Status | file:line |
|------|--------|-----------|
| 1 | FIXED NOW | server/src/index.js:36-62 |
| 2 | FIXED NOW | render.yaml:17-18 |
| 3 | FIXED NOW | client/src/components/ReminderManager.jsx:135-172 |
| 4 | ALREADY FIXED | shared/reminders.js:208-227 |
| 5 | FIXED NOW | client/src/pages/Settings.jsx:137-163 |
| 6 | FIXED NOW | client/src/components/widgets/FocusTimerWidget.jsx:118-139 |
| 7 | ALREADY FIXED | client/src/components/CarryOverFlashcard.jsx:83-137 |
| 8 | FIXED NOW | client/src/components/widgets/TodayCalendarCard.jsx:33-34,117-119 |
| 9 | FIXED NOW | shared/dates.js:267-297 |
| 10 | FIXED NOW | client/src/pages/Today.jsx:285-301 |
| 11 | ALREADY FIXED | server/src/routes/admin.js:242-245, vision.js:41-45, icks.js |
| 12 | FIXED NOW | server/migrations/018_audit_logs_index.sql |
| 13 | FIXED NOW | client/src/components/widgets/TodayCalendarCard.jsx:75 |
| 14 | FIXED NOW | Board.jsx, Tasks.jsx, Money.jsx, Settings.jsx, Today.jsx |
| 15 | FIXED NOW | service-worker registration + update prompt |
| 16 | FIXED NOW | diary-uuid-collision, reminder-isSuccess-guard, today-calendar-pagination |

### Phase 0 Checklist
- [x] server/src/index.js: app.listen() after verifyDbConnection
- [x] render.yaml: migrations in startCommand, preDeployCommand added
- [x] ReminderManager.jsx: evaluateReminders waits for logsQuery.isSuccess
- [x] Settings.jsx: Bath and Water times validated as HH:MM
- [x] FocusTimerWidget.jsx: reset only in onSuccess
- [x] TodayCalendarCard.jsx: selectedDate sync + pagination for >50 tasks
- [x] shared/dates.js: isRecurringBillPaidForCycle counts late prior-month payment
- [x] Today.jsx: error states propagate to widgets
- [x] admin.js/vision.js/icks.js: 400 validation for invalid params
- [x] admin_audit_logs: append-only migration added with index
- [x] TodayCalendarCard.jsx: newUuid() instead of crypto.randomUUID()
- [x] Label/htmlFor pairs: all verified matching
- [x] Service worker: "Update available — Refresh" prompt added
- [x] Tests: cross-user diary UUID collision, reminder load readiness, calendar pagination

### Changed Files (Phase 0)
- server/src/index.js
- render.yaml
- client/src/components/ReminderManager.jsx
- client/src/pages/Settings.jsx
- client/src/components/widgets/FocusTimerWidget.jsx
- client/src/components/widgets/TodayCalendarCard.jsx
- shared/dates.js
- client/src/pages/Today.jsx
- server/db.js (migration)
- service worker registration

### Test Results (Phase 0)
- `npm run lint`: 0 errors
- `npm run test:unit`: ALL passing
- `npm run test:integration`: ALL passing (with TEST_DATABASE_URL)
- `npm run test:smoke`: iphone-390 + laptop-1440, zero console errors, zero failed requests
- `npm run build`: clean build

### QA Gate Outcome: PASS
Phase 0 complete. Ready for Phase 1.

---

## Phase 1: Glass UI Tokens, Mood-Reactive Ambient Backdrop & Surface Polish

### Summary of Changes
- Defined Flexible Dark Glass tokens (`--glass-anchor-bg`, `--glass-card-bg`, `--glass-border`, `--glass-highlight`, `--glass-shadow`), `.glass-anchor`, `.frosted-card`, `.ambient-backdrop`, and two-layer mood palette crossfade rules in `client/src/index.css`.
- Added client mood signal bus (`client/src/lib/moodSignal.js`) syncing `document.documentElement.dataset.mood` and custom events from `MoodWidget.jsx` (`emitMood`).
- Built `AmbientBackdrop.jsx` (`fixed inset-0 z-0`) with visibility-aware pause (`data-paused`) and two crossfading gradient layers (`ambient-layer`), mounted inside `AppShell.jsx` right before `Nav.jsx` with `relative z-10` on the main column.
- Applied `.glass-anchor` and `.frosted-card` across navigation and core widgets/pages (`Nav.jsx`, `MoodWidget.jsx`, `FocusTimerWidget.jsx`, `TodayCalendarCard.jsx`, `SpendingWidget.jsx`, `Money.jsx`, `Wardrobe.jsx`, `DressMeTab.jsx`, `ClosetTab.jsx`, `InsightsTab.jsx`, `PlannerTab.jsx`, `TripPackerTab.jsx`).

### Verified Code Proofs (`file:line`)
| Area | Evidence (`file:line`) |
|------|------------------------|
| Glass tokens, `.glass-anchor`, `.frosted-card`, `.ambient-backdrop` | `client/src/index.css:373-496` |
| Mood signal pub/sub & `data-mood` attribute | `client/src/lib/moodSignal.js:1-31` |
| Two-layer crossfade backdrop + visibility pause | `client/src/components/effects/AmbientBackdrop.jsx:1-72` |
| Root mount in `AppShell` (`z-0` backdrop, `z-10` content column) | `client/src/components/AppShell.jsx:12,56-61` |
| Mobile bottom nav frost & border token | `client/src/components/Nav.jsx:373` |
| Mood widget emitter + frosted surface + active ring | `client/src/components/widgets/MoodWidget.jsx:6,53,63,94-96` |
| Focus timer orb & frosted surface | `client/src/components/widgets/FocusTimerWidget.jsx:168` |
| Calendar & Spending widgets frosted surfaces | `client/src/components/widgets/TodayCalendarCard.jsx:120`, `client/src/components/widgets/SpendingWidget.jsx:90` |
| Money & Wardrobe frosted surfaces | `client/src/pages/Money.jsx:449,504,553,617,640`, `client/src/pages/Wardrobe.jsx:37`, `client/src/components/wardrobe/DressMeTab.jsx:346,514`, `client/src/components/wardrobe/ClosetTab.jsx:457,602`, `client/src/components/wardrobe/InsightsTab.jsx:54,63,102,142,187`, `client/src/components/wardrobe/PlannerTab.jsx:206,264`, `client/src/components/wardrobe/TripPackerTab.jsx:193,306` |

### QA Gate Outcome: PASS
- `[HUMAN CHECK]` Subjective frosted translucency, backdrop gradient smoothness, and physical mobile device contrast across light/dark themes.

---

## Phase 2: Shared View/Layout Preferences, Persistence & CSS Mode Attributes

### Summary of Changes
- Added canonical view/layout constants (`BACKGROUND_STYLES`, `SURFACE_STYLES`, `MOTION_LEVELS`, `DENSITY_MODES`, `TODAY_CARDS`, `DEFAULT_TODAY_CARD_ORDER`, `DEFAULT_VIEW_PREFERENCES`) and normalizers (`normalizeTodayCardOrder`, `normalizeViewPreferences`) in `shared/schemas.js` while keeping `DEFAULT_USER_PREFERENCES` unchanged for backwards compatibility.
- Extended `userPreferencesUpdateSchema` and `normalizeUserPreferences` (attaching view/layout keys only when present on the stored/input object) and updated `PATCH /api/me/preferences` in `server/src/routes/me.js` and `publicUser()` in `server/src/routes/auth.js` to merge partial updates cleanly, preserve all existing keys (`waterReminder`, `bathReminder`, `seasonalEffectsEnabled`, `xrUiEnabled`, `reminderPrefs`, `notifPermission`, `a2hsDismissed`, `installState`, `navHiddenModules`, `vibeCompanion`, `diary`), and delete `minimalSolidPrior` when `null`.
- Added `client/src/lib/viewPrefs.js` (`VIEW_PREFS_STORAGE_KEY = 'lifeos_view_prefs'`, `getLocalViewPrefs`, `saveLocalViewPrefs`, `clearLocalViewPrefs`, `applyViewPrefs`), wired root boot + server sync in `client/src/App.jsx`, logout cleanup in `client/src/hooks/useAuth.js`, and CSS attribute selectors (`[data-bg]`, `[data-surface]`, `[data-motion]`, `[data-density]`) in `client/src/index.css` with `@media (prefers-reduced-motion: reduce)` always taking precedence.

### Verified Code Proofs (`file:line`)
| Area | Evidence (`file:line`) |
|------|------------------------|
| View/layout enums, defaults, `TODAY_CARDS` (11 cards) | `shared/schemas.js:36-61` |
| `normalizeTodayCardOrder`, `normalizeViewPreferences`, `normalizeUserPreferences`, `userPreferencesUpdateSchema` | `shared/schemas.js:214-441` |
| `PATCH /api/me/preferences` merge preservation & `minimalSolidPrior: null` deletion | `server/src/routes/me.js:47-189` |
| `GET /api/me/export` normalized preferences | `server/src/routes/me.js:439` |
| `publicUser()` preferences normalization | `server/src/routes/auth.js:21-48` |
| Local view prefs storage & DOM dataset helper | `client/src/lib/viewPrefs.js:1-64` |
| Immediate mount apply + `user.preferences` sync + logout reset | `client/src/App.jsx:4,7,84-96` |
| Logout purge (`lifeos_vibe_prefs`, `clearLocalViewPrefs`, tour keys) | `client/src/hooks/useAuth.js:5-6,61-64` |
| `[data-bg]`, `[data-surface]`, `[data-motion]`, `[data-density]` & reduced-motion precedence | `client/src/index.css:497-648` |
| View preferences schema & `PATCH /api/me/preferences` unit tests | `server/tests/unit/view-preferences.test.js:1-408` |

### QA Gate Outcome: PASS

---

## Phase 3: Settings View & Layout Controls, Minimal Solid Mode & Today Card Customization

### Summary of Changes
- Built the **View & Layout** section in `client/src/pages/Settings.jsx` featuring optimistic updates (`applyViewPrefs` + `saveLocalViewPrefs`), a one-tap **Minimal Solid Mode** switch that snapshots prior `backgroundStyle`/`surfaceStyle`/`motionLevel`/`density` into `minimalSolidPrior` and restores them cleanly (clearing `minimalSolidPrior: null`), individual selectors for Background Style, Surface Style, Motion Level, and Density, and the 11-card Today dashboard show/hide + reorder list with **Reset to Default**.
- Updated `client/src/pages/Today.jsx` to read `normalizeViewPreferences(user?.preferences)` and `normalizeTodayCardOrder(viewPrefs.todayCardOrder)`, respect `todayHiddenCards`, and render all 11 `data-today-card` sections in user-defined order (preserving smart side-by-side pairing for `Mood`/`Focus` with `WaterWidget` and `Vision`/`Ick List`).

### Verified Code Proofs (`file:line`)
| Area | Evidence (`file:line`) |
|------|------------------------|
| Optimistic view pref persistence & rollback | `client/src/pages/Settings.jsx:155-221` |
| One-tap **Minimal Solid Mode** snapshot & restore | `client/src/pages/Settings.jsx:223-269,453-471` |
| Background, Surface, Motion, Density selectors | `client/src/pages/Settings.jsx:473-544` |
| 11-card Today order/visibility list & Reset to Default | `client/src/pages/Settings.jsx:546-619` |
| Today page preference normalization & hidden filter | `client/src/pages/Today.jsx:34-35,275-277` |
| 11 `data-today-card` sections | `client/src/pages/Today.jsx:658,725,802,1009,1016,1025,1183,1219,1273,1336,1343` |
| Dynamic ordered section renderer (`renderOrderedDashboardSections`) | `client/src/pages/Today.jsx:1357-1431,1685` |

### QA Gate Outcome: PASS
- `[HUMAN CHECK]` Subjective ergonomics of card reordering controls and compact density spacing on physical mobile devices.

---

## Phase 4: Privacy Welcome Notice, 10-Step Guided Tour v2 & Stacking-Context Fix

### Summary of Changes
- Implemented `client/src/lib/tour.js` with `CURRENT_TOUR_VERSION = '1.0'`, 10 curated `TOUR_STEPS` (40–60 words each, route + `quickTip` + `targetSelector`, admin-only Moderator Console step filtered by `getVisibleTourSteps` and honoring `admin_portal_path`), versioned `resolveTourPlan`, `WELCOME_DISMISSED_KEY`, and `dispatchReplayTour`.
- Created `client/src/components/WelcomeNotice.jsx` (`data-testid="welcome-notice"`) summarizing Circle Vault E2EE, private account isolation on free-tier Postgres over TLS, and click-only AI, with **Start Tour** and **Dismiss** actions.
- Updated `client/src/components/TourOverlay.jsx` (`data-testid="onboarding-tour"`) with quick-jump step pills, **Open Page**, **Back** / **Next** / **Finish** / **Skip**, Escape key handling, and `Settings.jsx` **Replay Tour** trigger.
- Fixed a CSS stacking-context collision found during visual QA where `<TourOverlay />` inside `<div className="relative z-10 ...">` sat beneath sibling `<VibeFeed />` (`z-20`) and blocked clicks on **Start Tour**: moved `<TourOverlay user={user} />` to root level in `AppShell.jsx` right before `<VibeFeed user={user} />` and raised both `WelcomeNotice.jsx` and `TourOverlay.jsx` overlays to `z-40` centered on desktop (`lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2`).

### Verified Code Proofs (`file:line`)
| Area | Evidence (`file:line`) |
|------|------------------------|
| 10-step `TOUR_STEPS`, `getVisibleTourSteps`, `resolveTourPlan`, storage helpers | `client/src/lib/tour.js:1-228` |
| `WelcomeNotice` E2EE/privacy copy, `z-40`, desktop centering, actions | `client/src/components/WelcomeNotice.jsx:1-82` |
| `TourOverlay` `z-40`, desktop centering, step navigation & `WelcomeNotice` fallback | `client/src/components/TourOverlay.jsx:1-288` |
| Root `<TourOverlay />` placement outside `z-10` content column | `client/src/components/AppShell.jsx:139-140` |
| Settings **Replay Tour** button | `client/src/pages/Settings.jsx:39,1072-1089` |
| Logout cleanup of `WELCOME_DISMISSED_KEY` & `SEEN_TOUR_VERSION_KEY` | `client/src/hooks/useAuth.js:5,62-63` |
| Tour v2 & Welcome Notice unit tests | `server/tests/unit/tour-v2.test.js:1-181` |

### Verification Results (All Phases Final Gate)
- `npm run lint` (`eslint .`): **0 errors**
- `npm run test:unit`: **36 test files passed, 175 tests passed** (includes `view-preferences.test.js` and `tour-v2.test.js`)
- `npm run build` (`vite build`): **clean build**, PWA service worker generated (`87 entries`)
- `npm run test:integration`: **16 test files passed, 44 tests passed**
- `npm run test:smoke`: **2/2 passed** (`iphone-390` + `laptop-1440`)
- Playwright 4-matrix visual QA (`390x844` mobile & `1440x900` desktop, light & dark modes): verified `AmbientBackdrop` two-layer mood crossfade, `Minimal Solid Mode` toggle & restore, Today card customization, and post-fix `WelcomeNotice` **Start Tour** clickability & 10-step `TourOverlay` progression with zero console errors or overlapping controls.
- `[HUMAN CHECK]` Final human sign-off on subjective aesthetic feel (glass blur intensity, mood color warmth, tour copy tone) and real-device iOS/Android Safari/Chrome touch feel.

### QA Gate Outcome: PASS
All Phases (0–4) verified and passing.
