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