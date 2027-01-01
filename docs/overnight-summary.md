# 2027 Life-OS — Release & QA Summary

- **Completed:** 2027-01-01 12:04 IST
- **Branches:**
  - `feat/glass-ui-and-tour` (`8e08897` — ancestor of `feat/money-intelligence`)
  - `feat/money-intelligence` (includes Glass UI/Tour + Money 2.0 M1–M5 + Workbox tuning + IST greeting fix)

## Shipped Scope
- **Phases 0–4 (Glass UI & Tour):** Frosted glass headers/summary strips (zero `backdrop-filter` on repeating rows), per-user view preferences, and the 10-step guided tour.
- **Money 2.0 (M1–M4 + Calculators):** Smart capture (OCR/voice/share target), pace & Wrapped analytics, SQL Ask Money, SplitMoney + UPI QR settlements, bulk statement import & dedupe, and India Tax/FD/RD calculators.
- **Money 2.0 M5-plan (Plan Hub):**
  - Pure math & subscription cadence detection (`shared/moneyPlan.js`) + strict Zod schemas (`shared/schemas.js`).
  - User-scoped API routes (`server/src/routes/moneyPlan.js`) for Credit Cards, Loan EMIs, Savings Goals, and auto-detected Subscription conversion, with `/api/me/export` support and zero leakage in Circle/Moderator/Admin endpoints.
  - Plan Hub UI (`client/src/components/money/PlanHubTab.jsx`, `client/src/hooks/useMoneyPlanQueries.js`) wired into `client/src/pages/Money.jsx` with on-device EMI prepayment simulator.
- **Today Screen IST Greeting Fix:** Added `shared/greeting.js` (`hourInTz`, `greetingForHour`, `greetingInTz`) using `hourCycle: 'h23'` so `05:00–11:59 IST` always displays "Good morning" instead of "Good afternoon".
- **PWA Precache Tuning:** Updated `client/vite.config.js` Workbox `globIgnores`, reducing precache payload from `3,270.52 KiB` to `2,462.09 KiB` (90 entries).

## Automated QA Results
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run test:unit`: PASS (42/42 files, 257/257 tests)
- `npm run build`: PASS (860ms, Workbox precache 90 entries / 2,462.09 KiB)
- `npm run test:integration`: PASS (21/21 files, 66/66 tests)
- `npm run test:smoke`: PASS (2/2 Playwright E2E — `iphone-390` and `laptop-1440`)

## Human Checks Before / After Merge
- [ ] Turn off Cline YOLO Mode (`Cline Settings -> Features -> YOLO Mode`).
- [ ] Open and merge PR `feat/money-intelligence` -> `main`.
- [ ] Deploy on Render/Neon: verify migrations `019_money_intelligence_core.sql` and `020_split_money.sql` apply cleanly, confirm `REDIS_URL` uses `rediss://` (if Upstash is active), and run `npm run smoke:live`.
- [ ] Phone verification: Android Share Sheet (`/money?share=1`), iOS Paste/Pick Screenshot, real UPI QR scan in GPay/PhonePe, and 1 live opt-in Gemini Vision scan.