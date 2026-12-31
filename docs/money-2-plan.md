# 2027 Life-OS — Money 2.0 Intelligence Plan (`feat/money-intelligence`)

## 1. Architecture & ₹0/month Free-Tier Design

### Deterministic Local-First & SQL-Exact Computation

- **Zero paid third-party financial APIs** (no Plaid, Finvu, or cloud OCR billing): all core calculations, parsing, pacing, and split math run deterministically in shared pure modules or Postgres SQL:
  - `shared/indiaCalculators.js`: FY 2025-26 / 2026-27 New Regime Income Tax (with ₹75,000 standard deduction, Section 87A rebate up to ₹12L taxable / ₹12.75L salaried gross, marginal relief, and 4% Health & Education Cess), plus FD, RD, and SIP/goal compound calculators.
  - `shared/expenseParser.js`: Deterministic shorthand (`"chai 40 upi #tea"`), bank/UPI SMS paste parser, and multi-item text splitting without network calls.
  - `shared/moneyPace.js`: Daily safe-to-spend velocity, weekly cap pacing, category burn rate, and subscription cadence detection.
  - `shared/splitMath.js`: Integer-paise exact arithmetic (no IEEE-754 float drift), equal/exact/percentage/shares allocation with deterministic remainder distribution, and greedy minimum-transfer debt simplification.
  - **Database precision**: Postgres `NUMERIC(12,2)` for ledger amounts, budgets, cards, EMIs, and goals; integer paise (`BIGINT`) for split shares and settlements.

### Bundle Hygiene via Lazy Dynamic `import()`

- Keep the initial client JS bundle lean and Rolldown chunks `< 500 kB` by loading heavy parsers/generators **only via dynamic `import()` on explicit user action**:
  - `tesseract.js`: lazy-loaded inside `client/src/lib/upiOcr.js` when the user invokes on-device UPI/receipt OCR.
  - `pdfjs-dist` & `xlsx`: lazy-loaded inside `client/src/lib/statementParsers.js` when the user uploads `.pdf` or `.xlsx`/`.xls` statements.
  - `qrcode`: lazy-loaded inside `client/src/components/money/UpiSettleSheet.jsx` when generating a `upi://pay` QR code.

### Explicit Privacy Badges on Every Capture & AI Control

Every Money 2.0 capture, import, calculator, and AI widget displays a clear badge:

1. **On-Device**
   - Shorthand parser, SMS paste parser, CSV/OFX/XLSX/PDF statement text parsing, local UPI OCR (`tesseract.js`), and India Tax / FD / RD calculators.
2. **Your Private Ledger**
   - Postgres tables scoped strictly by `req.user.id` (`expenses`, `budgets`, `credit_cards`, `loan_emis`, `savings_goals`, etc.), never exposed through `/api/circle`, `/api/moderator/*`, or `/api/admin/backup`.
3. **Uses Gemini AI (On Click Only)**
   - Opt-in receipt/PDF Vision scan (`POST /api/money/scan`) and natural-language Money Q&A (`POST /api/expenses/ask`) — strictly user-triggered on button click, never invoked automatically or in background.

---

## 2. Database Migrations (Append-Only & Idempotent)

Starting strictly after `server/migrations/018_audit_logs_index.sql`:

### `019_money_intelligence_core.sql`

- Extends `expenses` (`ADD COLUMN IF NOT EXISTS`):
  - `entry_type` (`TEXT NOT NULL DEFAULT 'expense'` — e.g. `expense` / `income` / `transfer`)
  - `merchant` (`TEXT`)
  - `payment_method` (`TEXT`)
  - `tags` (`TEXT[] NOT NULL DEFAULT '{}'`)
  - `source` (`TEXT NOT NULL DEFAULT 'manual'`)
  - `dedupe_hash` (`TEXT`)
  - Partial unique index: `CREATE UNIQUE INDEX IF NOT EXISTS expenses_user_dedupe_uidx ON expenses (user_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL;`
- Extends `budgets` (`ADD COLUMN IF NOT EXISTS`):
  - `weekly_cap` (`NUMERIC(12,2)`)
  - `rollover_enabled` (`BOOLEAN NOT NULL DEFAULT false`)
- Creates user-scoped planning tables (`CREATE TABLE IF NOT EXISTS ...` with `user_id` FK & indexes):
  - `credit_cards` (name, last4, credit_limit, current_balance, statement_day, due_day, created_at)
  - `loan_emis` (title, principal, annual_rate, tenure_months, emi_amount, paid_months, next_due_day, created_at)
  - `savings_goals` (title, target_amount, current_amount, target_date, monthly_contribution, created_at)

### `020_split_money.sql`

- Creates Split Money tables (`CREATE TABLE IF NOT EXISTS ...`):
  - `split_groups` (id, owner_user_id, name, invite_token_hash — SHA-256 hex, never plaintext — `invite_expires_at`, created_at)
  - `split_group_members` (id, group_id, user_id nullable for external friends, display_name, upi_id, created_at)
  - `split_expenses` (id, group_id, paid_by_member_id, title, total_paise `BIGINT`, split_mode, shares JSONB, incurred_on, created_by_user_id, created_at)
  - `split_settlements` (id, group_id, from_member_id, to_member_id, amount_paise `BIGINT`, method, note, settled_at, created_by_user_id)

---

## 3. Pino Redaction & Logout Hygiene

### `server/src/logger.js`

- Extend `REDACT_PATHS` so sensitive financial payloads and UPI handles never hit server logs:
  - `'req.body.transactions'`
  - `'req.body.statement'`
  - `'req.body.upiId'`

### `client/src/hooks/useAuth.js`

- Extend logout cleanup alongside `clearUserOfflineData()`, `clearUserWardrobePhotos(prevUserId)`, `clearLocalViewPrefs()`, and `localStorage.removeItem('lifeos_vibe_prefs')`:
  - Purge PWA share-target media blobs/records (IndexedDB `shareTargetDb` + `lifeos_share_target*` keys).
  - Purge statement-import drafts (`lifeos_statement_draft*` / `life-os-statement-draft*` localStorage keys).

---

## 4. Execution Phases & Verification Gates

### `M5-calc`: India Financial Calculators

- **Scope**: `shared/indiaCalculators.js` + Tax / FD / RD calculator UI in Money (`On-Device` badge).
- **Verification Gate**: Unit tests covering FY 2025-26/2026-27 New Regime benchmarks including **₹12,75,000 gross salary → ₹0 tax** (after ₹75k std deduction + 87A rebate), **₹15,00,000 → ₹97,500**, and **₹20,00,000 → ₹1,92,400**, plus FD/RD compounding accuracy and `npm run lint`.

### `M1`: Frictionless Capture, Voice, Local OCR & PWA Share Target

- **Scope**: Migration `019_money_intelligence_core.sql`, `shared/expenseParser.js`, `VoiceExpenseButton.jsx` (Web Speech API graceful fallback), lazy `client/src/lib/upiOcr.js` (`tesseract.js` dynamic import), opt-in `POST /api/money/scan` (`Uses Gemini AI (On Click Only)`), PWA `share_target` manifest + service worker handoff, and iOS **Paste / Pick Screenshot** fallback action.
- **Verification Gate**: Unit & integration tests for shorthand/SMS parsing, `dedupe_hash` partial index idempotency, 401/400/404 enforcement, and bundle check confirming `tesseract.js` is not in the initial entry chunk.

### `M2`: Spending Pace, Tags, Payment Breakdowns, Money Q&A & Weekly Wrapped

- **Scope**: `shared/moneyPace.js`, Postgres `#tags` (`UNNEST(tags)`) & `payment_method` SQL aggregation endpoints, opt-in `POST /api/expenses/ask` (deterministic SQL summary context + `Uses Gemini AI (On Click Only)`), and `WeeklyMoneyWrapped.jsx` visual card.
- **Verification Gate**: Unit tests for `moneyPace.js`, integration tests for tag/method SQL totals & cross-user isolation, and `390x844` / `1440x900` layout checks.

### `M3`: Split Money & UPI Settlement

- **Scope**: Migration `020_split_money.sql`, `shared/splitMath.js` (integer-paise exact split + greedy solver), `server/src/routes/splits.js` (SHA-256 `invite_token_hash` + expiry validation, strict group membership checks), and `UpiSettleSheet.jsx` with lazy `qrcode` dynamic `import()`.
- **Verification Gate**: Unit tests verifying zero paise loss across uneven splits and minimal settlement edges; integration tests verifying invite expiry, 404 non-member isolation, and Pino redaction of `upiId`.

### `M4`: Statement Import (CSV / OFX / XLSX / PDF)

- **Scope**: `client/src/lib/statementParsers.js` (CSV & OFX locally; `xlsx` and `pdfjs-dist` via dynamic `import()`), `POST /api/expenses/import` supporting `dryRun: true` preview and deterministic SHA-256 `dedupe_hash` batch insert with skipped-duplicate reporting.
- **Verification Gate**: Unit tests for CSV/OFX/XLSX/PDF normalization and hash stability; integration tests confirming `dryRun` writes zero rows, re-importing skips duplicates cleanly, and `req.body.transactions` / `req.body.statement` are redacted in logs.

### `M5-plan`: Subscriptions, Credit Cards, Loan EMIs & Savings Goals

- **Scope**: Auto-detected recurring subscription surface from ledger cadence, Credit Card utilization tracker (`credit_cards`), EMI payoff progress (`loan_emis`), and Savings Goals CRUD & UI (`savings_goals`).
- **Verification Gate**: Integration tests for CRUD, cross-user **404** isolation across all new tables, `/api/me/export` inclusion, logout cleanup (`useAuth.js`), full `npm run lint`, `npm run test:unit`, `npm run test:integration`, `npm run build`, and `npm run test:smoke`.
