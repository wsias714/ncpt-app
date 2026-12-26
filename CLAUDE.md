# CLAUDE.md

Notes for Claude Code sessions in this repo.

## Project
NCPT Books app: a phone-first PWA (React + Vite + TypeScript) that fronts the NCPT Books Google Sheet for Wade and Julie. Plan and decisions (authoritative): `~/Projects/CFO/ncpt_books/docs/MOBILE-APP-PLAN.md`. Built: Today, Transactions (booking sheet), Reports, Unpaid. The app reads only the `App *` tabs plus `P&L`, `Balance Sheet`, `Accounts` and writes only appended rows to `App Decisions` (a re-book, or `IGNORE` with a required reason, column F left blank for Python), `App Send` (invoice approvals; `DRAFT_VISIT` = [Key, Fingerprint] from the To do list; `MARK_SENT` / `MARK_ISSUED` / `VOID` / `CLOSE_OUT` = [Number, ""]; `CLOSE_OUT` is the "No email: close out with the deposit" button on a Ready to send card: the script discards the draft and sets the invoice ISSUED so the bank deposit matcher closes it), `App Approvals` (payroll run approve/revoke) and `App Filings` (a filing recorded as done, or a Due-screen Done / Not needed mark with no confirmation number). It reads `App Upcoming` (expected invoices from Julie's calendar, codes only, so the To do list works with names off; read on its own so a missing tab is just empty) and `App Outbox` (recipients and email text) at runtime when names are on, like Customer Codes and `App Matches` (proposed deposit matches, codes only; read on its own, a missing tab = nothing shown) at runtime; a match is answered by ONE appended `App Decisions` row `match:<Match id>` + `APPROVE` or `REJECT` (Python validates it and fills Status) (never read `Invoices`, `Journal`, `Customers`, `Payers`, `Review`); phases 2-5 are in README ROADMAP.

**Mileage (from 1/1/2027; Wade, 2026-12-08).** The app is the mileage source from that date; Stride stays the source before it. The app reads `App Mileage` (codes only, written by `ncpt_books/mileage_app.py`; missing = nothing shown) and appends one row per setting edit to `App Mileage Set` [Code, After, Miles, Weekday, Who, When] (latest row per Code+After+Weekday wins; Code `START` + After = a place + Weekday = that weekday's day starts there). Mileage is NOT on the invoice and has no confirm button of its own: tapping Create invoice (the `DRAFT_VISIT` row) is the passive consent that confirms that visit's miles, and Python logs them. Miles are stored once per customer code (one-way from home); a visit after another patient uses the leg from the prior patient, or the patient's standard miles marked estimated until the pair is entered. Logic and tests: `ncpt_books/trips.py`, `mileage_app.py`; app side `src/lib/mileage.ts`, `src/screens/MileageScreen.tsx`.

**Feedback** (header link): the shared widget (`src/lib/feedback.js`, vendored from `~/Projects/_shared/feedback`, don't edit the copy) appends one row per tap to `App Feedback` [Id, Kind, Text, When, Who, Device, Version]. Only the typed note travels. `ncpt_books/feedback_pull.py` holds back any note that matches a patient name, email or phone before it reaches the feedback ledger.

## Deploy rule
GitHub Pages from `main` via `.github/workflows/deploy.yml`, live at https://wsias714.github.io/ncpt-app/ (remote `git@github.com:wsias714/ncpt-app.git`). Push to `main` only after `npm run check` exits 0 (gate on the exit code, never on piped output). Features that can send or file stay inert until their server-side switch is on (e.g. invoice sending needs Send.gs deployed and `send_enabled = yes`).

## Data
- Source of truth is the NCPT Books Sheet (id in `.env.example`), read with the signed-in user's own Google token. No Dropbox sync here: patient data must stay in Julie's Google Workspace (CMIA).
- Wade and Julie share one Google account, so the app asks "Who is this?" and stamps that label (`src/lib/who.ts`) on every write.
- Sheet data lives in per-session memory only. Never put sheet data in localStorage or IndexedDB (until phase 5, codes and amounts only).
- Tab layouts come from `~/Projects/CFO/ncpt_books/publish.py` and `close.py`. The generated tabs are rebuilt by `ncpt_books`; the app never edits them. Writes (later phases) go only to input tabs.

## Profit windows
3M, 6M and 12M are the last N COMPLETE months ending the month before the as-of month (the as-of month is open); 1M is that open month so far ("nothing booked yet" when empty); YTD is January through the as-of date. All of it lives in `periodWindow`/`periodMonths` in `src/lib/parse.ts`; Today, its chart (`profitPoints`) and Reports use the same helpers. A past year's report passes `asOfComplete`.

## Customer names (runtime only)
- Names are displayed from the user's own Google Sheet (`Customer Codes` tab, [Customer, Code]) at runtime only, held in memory for the session (`src/lib/names.ts`). Never in code, repo, fixtures (made-up "Doe, Pat" names only), build output, localStorage/IndexedDB or logs. Only the `ncpt.names` boolean preference is stored.
- AI tools driving the app MUST always open it with `?names=off` (e.g. `http://localhost:5173/?names=off`). That skips the `Customer Codes` fetch entirely. Never screenshot or read a page that has names on. Do not read the `Customers`, `Payers`, `Journal` or `Review` tabs.

## Rules
- The app never pays or files anything. It never sends email itself: Julie or Wade approves a previewed invoice email (Wade, 2026-10-28) and the Apps Script in Julie's account sends it after re-checking the draft. AI tools never approve, send or read `App Outbox` (it is skipped with `?names=off`). Never add a Gmail or other new OAuth scope to the app for this.
- No patient identifiers (names, emails, phones, addresses, clinical info) in the repo, fixtures, tests, logs, storage or screenshots. Use codes ("Customer V") and made-up numbers.
- No secrets. The OAuth client ID is public; there is no client secret anywhere.
- Run `npm run check` before every commit.
