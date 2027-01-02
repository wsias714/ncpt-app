# NCPT Books app

Phone-first PWA (React + Vite + TypeScript) that is a front end to the NCPT Books Google Sheet. Screens: Today, Invoices, Mileage, Due, Payroll run, Filing kits, Books, Reports, Clients (see Screens below). It reads only the masked, app-ready tabs `App Summary`, `App Transactions`, `App Monthly`, `App Invoices`, `App Decisions`, `P&L`, `Balance Sheet`, `Accounts` (missing tabs show empty states). The writes are appended rows on four input tabs: `App Decisions` (Entry, Account, Note, Who, When; Python applies it at the next publish), `App Send` (Number, Fingerprint, Action, Who, When; see Invoices below), `App Approvals` and `App Filings` (see Payroll run and Filing kits below). It also reads `App Payroll` and `App Kits`, and `App Matches` (proposed deposit matches, see Invoices) and `App Upcoming` (expected invoices for the next 7 days from Julie's calendar, codes only, works with names off). These are read on their own: a missing tab is just empty, a read that fails says so on the screen. `App Send` also takes `DRAFT_VISIT`, `MARK_SENT`, `MARK_ISSUED`, `VOID` and `CLOSE_OUT` rows, and `App Decisions` takes `IGNORE` (see Invoices and How it works below). Raw `Invoices`, `Journal`, `Customers`, `Payers`, `Review` are never read. The only other tab read is `Customer Codes` (names, see below), and only when names are on. Target state and decisions: `~/Projects/CFO/ncpt_books/docs/MOBILE-APP-PLAN.md`.

The app never pays or files anything and never sends email itself (an approved invoice is emailed by the Apps Script in Julie's account, see Invoices below), and holds no patient identifiers in code, repo, fixtures or build output. Data tabs carry codes ("Customer V") only.

## Screens

The design is `design/DESIGN.md` (tokens and rules in `src/styles.css`). Fonts are self-hosted in `src/fonts/` (Ysabeau Office and Hanken Grotesk, OFL).

- **Three parts, always in this order:** Needs you (the only place with boxed buttons), Waiting (each row says what for) and Closed (folded). The numbers stay at the top as you scroll.
- **Julie's work and Wade's work never share a list, a count or a main button.** Julie: visits, invoice emails, drafts with no email, payments owed, calendar fixes. Wade: deposits to OK, bank lines, deadlines, payroll, filing kits, new clients, what blocks closing a month. The other person's work is under "For Wade" / "For Julie", folded and not counted, with everything still usable. The mapping is `OWNER` in `src/lib/work.ts`.
- **One list behind every number.** `buildWork` in `src/lib/work.ts` puts each thing in one part for one person; the headings, index, bottom bar, rail and Menu all count from it. The wording is in `src/lib/say.ts`.
- **Navigation:** on a phone, a bottom bar (Today, Invoices, Due, Books, Menu); from 1000px a left rail with every screen. Refresh, Feedback, Sign out and the Names switch are in the rail and Menu (Refresh and Names also in the phone header).
- **Today** focuses on Julie's daily patient tasks and invoicing: visits/appointments, Create invoice, invoices to send (short rows linking to the invoice view), notes, addresses, calendar fixes, visit links, and prospects. Coming-visit rows live here. At the very bottom of Today is a small **Books** section showing only Books "needs" items that are late or due within 7 days (hidden when none; deposits without a due date never show on Today). It has three views (Wade, 12-29): *Today*, *Week ahead*, and *Months*. A line under the date shows the money received this year. `src/lib/ahead.ts`.
- **Invoices** has two views at the top: **Open** (default) and **History**. *Open* is one flat list of invoices not paid or void, newest first (client, month, amount, status word: `To send`, `Awaiting payment` with `late` when past due, or `Sending`). *History* groups every paid and void invoice by month, newest first, with a client filter. Same for both users. Tapping any row opens the invoice detail (`InvoicePaper`, `"Lines are not here yet"` when lines are missing, `Open PDF` when known, email when in the outbox, and action buttons only for open invoices).
- **The numbers** (Wade, 12-30): the headline and chart are earnings before owner pay (profit plus net wages and the 401k match, so both sides of payroll tax stay as expenses); accounting profit is the small text and the chart's readout. The line under the date is money received.
- **Planner** (Wade, 12-30): Today and Week ahead show each stop's start and end, clients seen in the same slot as one stop, the drive to it (from home first), the drive home and the day's miles and driving time, with a red line when the gap is shorter than the drive. From `App Week`, written by the Apps Script (`CFO/ncpt_books/apps-script/Week.gs`): codes, times, miles and minutes only, never addresses. Days it does not cover fall back to the plain list. `src/lib/week.ts`.
- **Prospects** have an Archive button: off the list, still on the client sheet (`DROP` on `App Send`).
- **Books** has the admin and accounting "needs" items at the top (payroll run and payment legs, deadlines, filing kits, deposits to OK, bank lines to book, close blockers), with their existing actions, followed by Every line with search and filters. **Reports** has the income statement, balance sheet, trends and year over year.
- Every write asks first in a sheet, which cannot be closed while it saves. The one exception is Cancel send, which acts at once.

## Customer names (runtime only)

Names are displayed from the user's own Google Sheet at runtime and nowhere else. After sign-in the browser reads the tab `Customer Codes` (header `[Customer, Code]`, Customer like "Last, First & First", Code like "Customer V") and keeps code -> "First Last" in memory only. Every screen then substitutes names for codes (invoices, Today, transaction descriptions; search matches names and codes). Unmapped codes stay as codes.

- Names switch, default on. Only that boolean (`ncpt.names`) is saved in localStorage.
- `?names=off` forces names off for that page load, ignores the saved preference, hides the toggle and never fetches `Customer Codes`.
- Names are cleared on sign out or reload. They never touch localStorage, IndexedDB, logs or the service worker cache.
- AI tools and automated tests driving the app must always open it with `?names=off`, and must not screenshot or read pages with names on.

## Run

```
npm install
cp .env.example .env.local   # then set VITE_GOOGLE_CLIENT_ID
npm run dev                  # http://localhost:5173
npm run check                # pii scan + tests + typecheck + build
```

`VITE_GOOGLE_CLIENT_ID` is an OAuth *web application* client from the `tillerautomation` Cloud project (public, no secret). Authorized JavaScript origins must include `http://localhost:5173` and the Pages origin. Scopes: `spreadsheets`, `drive.file`.

## How it works

- Sign-in: Google Identity Services token client, token held in memory only.
- "Who is this?" (Wade or Julie): a label in localStorage, stamped on every write (`src/lib/who.ts`).
- Reader (`src/lib/sheets.ts`): Sheets REST `values:batchGet` for the app tabs above (falls back to tab-by-tab if one is not published yet), cached in memory per session. Nothing from the Sheet touches localStorage or IndexedDB. The service worker caches the app shell only.
- Parsers (`src/lib/parse.ts`): pure, unit-tested against made-up fixtures (`src/lib/fixtures.ts`).
- Invoices come from `App Invoices` (codes only; anything not shaped like a code shows as "Unlabeled"). Columns: Number, Code, Invoice date, Due, Total, Status (DRAFT SENT ISSUED PAID VOID WRITTEN_OFF), Source, Paid on, Deposit, Email draft (Y/N). An older 7-column grid still parses (then "paid in last 30 days" uses the invoice date and every draft counts as ready to send).
- Booking: rows in a closed month (`Locked` = yes) cannot be re-booked. A saved decision shows "pending" until the published Category code matches (IGNORE compares case-insensitively). Python writes column F (Status) of `App Decisions` back after each build: `applied | ignored | superseded | rejected: <why>`; a rejected decision is not pending and the row shows "not applied: <why>".
- Ignore: the booking sheet has an "Ignore this line" choice that needs a reason (no names) and appends `[Entry, IGNORE, Note, Who, When]`. An ignored line (Status `ignored`, Category code `IGNORE`, name `Ignored: <reason>`) shows muted as "Ignored: <reason>" and stays out of the books. A deposit shows its `Applied to` (`App Transactions` column 11, e.g. `Invoice 3534 (Customer C)`) as a sub-line.

## PII checks

`npm run check` runs `scripts/pii-scan.mjs` (tripwire for emails, SSN, phone, street, "Customer <Name>" patterns in `src/` and `public/`). Manual step, since the guard lives in the CFO repo: from `~/Projects/CFO` run `python3 -m ncpt_books.pii_guard ~/Projects/ncpt-app` before each commit. It loads names from the Drive Customers and Payers tabs (a Google call), so it was not run during the offline scaffold.

## Invoices: approve and send from the phone

- **Visits to invoice** and **Waiting, For the visit** (`App Upcoming`, `src/lib/upcoming.ts`; works with names off): Create invoice is offered only for READY. A per-visit invoice is also drafted by the script itself when the appointment ends (not monthly; Invoice Settings `auto_draft` = no turns it off), so it usually arrives already drafted and the button is for a visit that ran short. The confirm sheet warns when there is no visit note yet; confirming appends `[Key, Fingerprint, DRAFT_VISIT, Who, When]` to `App Send` and the visit moves to Waiting. Unlinked calendar events and missing addresses show under "To fix outside the app". Contract test: `src/lib/upcoming.golden.json` is a copy of the Apps Script's golden grid (CFO `ncpt_books/apps-script/upcoming.golden.json`; synthetic).
- **Emails to approve** (`App Outbox`, names on only): Read the email shows it exactly as it will go out (recipient, Cc, subject, body, PDF link), beside the list on a desktop and as its own page on a phone. Approve and send comes after the email; confirming appends one row to `App Send`. The Apps Script (`CFO/ncpt_books/apps-script/Send.gs`, every minute) re-reads the Gmail draft, refuses if anything differs from the fingerprint you previewed (or the invoice is no longer a DRAFT, or it was already sent), and otherwise sends from Julie's account and marks the invoice SENT. Cancel send, in Waiting, withdraws it before the script picks it up. "No email: close out with the deposit" appends `[Number, "", CLOSE_OUT, Who, When]` for a patient who pays in person: the script discards the Gmail draft and sets the invoice ISSUED, counted as owed until the bank deposit matcher closes it.
- **Drafts with no email** (`App Invoices` DRAFT with Email draft N): Handed it over / Sent it another way / Void this invoice append `[Number, "", MARK_ISSUED | MARK_SENT | VOID, Who, When]` to `App Send`.
- **Waiting, For payment** (SENT or ISSUED, late ones first) and **Closed, Paid** (last 30 days, with Paid on and Deposit): by code, so they work with names off.
- A request the script has not acted on in a few minutes comes back to Needs you and says it did not go through.
- `App Outbox` (written by the script) holds recipients and email text, so it is read like Customer Codes: only with Names on, into memory only, never by AI tools (`?names=off` skips it, and the screen says so).
- Sending stays OFF until Invoice Settings has `send_enabled = yes` (flip it at the Wave cutover).
- No new Google scopes: the app still uses spreadsheets + drive.file; only the script's own Gmail scope sends.

**Deposit matches (`App Matches`).** Python proposes which invoice(s) a bank deposit paid and publishes the generated tab `App Matches` (Match, Deposit date, Amount, Rail, Confidence, Code, Invoices, Invoice total, Variance, Status, Why, Alternatives; codes only, read on its own so a missing tab is just nothing shown). Each `proposed` row is under **Deposits to OK**, Wade's, on Invoices and Today: amount, rail, date, code and invoice(s), the Why line, and for medium and low the doubt first, in red, with "Could also be" and every alternative. **Approve** or **Not this one**, each behind a confirm sheet, appends ONE row `[match:<Match id>, APPROVE | REJECT, Note, Who, When]` to `App Decisions` (the same writer as a booking); Python validates it, fills the Status column and, after a reject, proposes the next best match. It then waits under "For the hourly update" for the session (an earlier answer still found in `App Decisions` also shows as answered). `validated` matches are not listed here: the paid invoice shows under Closed, Paid. Contract test: `src/lib/matches.golden.json`.

## Due

The Due screen reads `App Deadlines` (codes only, generated by `ncpt_books/compliance.py`; header Id, Title, Domain, Kind, Period, Due, Raw due, Rolled, Days left, State, Blocker, Method, Level, Verify, Bench, Note). Late items and those due within 7 days are in Needs you. The rest wait: blocked ones first, then by week (Monday start) for 90 days, "No date yet", and "Later than 90 days" folded. Done and exempt ones are in Closed. Days left are recomputed from the due date in the browser (`src/lib/deadlines.ts`). The app files nothing. Each open, dated item has **Mark done** and **Not needed** (in Waiting, tap the row): after a confirm, one `App Filings` row with no confirmation number (Method `Done` or `Not needed`); the publish takes it off the list and completes its Bench row (`filings.close_checkoffs`). Not offered on F1, F2, C1-C3 or on a filing or payment with a kit: those need their confirmation number (Record as filed). To undo, delete the row in `App Filings`. Dates may be ISO or M/D/YYYY.

## Payroll run and filing kits

In the rail on a desktop, in Menu on a phone, and linked from Due and Today. Neither screen pays, files or signs in anywhere: they show figures to copy and record what you did.
- Payroll run (`App Payroll`, long format Section, Key, Label, Amount, Due, Status, Detail; sections run, check, leg, filing, meta; built by `ncpt_books/payroll_app.py`): the run amounts, the checks (a blocking one is red and keeps Approve disabled), the four bank payments (late or mismatched in Needs you, in time in Waiting, matched in Closed) with the exact amount to copy, and the 941 and DE 9/9C figures. Approve run (after a confirm sheet that lists the amounts and says "Payments, filings and portal sign-ins stay manual") appends `[PAYROLL_RUN, ref, fingerprint, amounts JSON, APPROVE, who, when]` to `App Approvals`; Revoke appends REVOKE. The state (approved, stale, none, revoked) comes from the meta row Python computes, so it updates at the next publish.
- Filing kits (`App Kits`, Kit, Period, Order, Line, Label, Value, Source, Tie, Status; built by `ncpt_books/kits.py`): each kit's fields in form order with Copy buttons, tie-outs (ok / FAIL), verify and blocked notes. A Due item opens its kit when Id and Period match (DE 9C maps to the DE 9 kit). "Filed" (confirmation number, amount, date, method, then a confirm step) appends `[Id, Period, Confirmation, Amount, Filed on, Method, Who, When, Note]` to `App Filings`; the deadline turns done at the next publish.
- Missing tabs show friendly empty states.

## Demo mode (dev server only)

`http://localhost:5173/?demo=1&names=off` shows made-up data for every state, dated around today. It reads nothing from Google and writes nothing. Switches (`src/lib/demo.ts`):
- `&who=Julie|Wade|none` (none = "Who is this?"), `&fake=1` (codes shown as invented names), `&outbox=on` (made-up email previews with names off)
- `&clear=1` (nothing to do), `&upcoming=none`, `&matches=none`, `&kits=none`, `&payroll=block|none|approved|stale|revoked`
- `&fail=visits|emails|deposits|clients|mileage|save` (comma separated: a list that will not load, a save that fails), `&slow=1` (slow saves), `&request=failed`

## Deploy

GitHub Pages from `main` via `.github/workflows/deploy.yml`: every push to `main` goes live (rule in `CLAUDE.md`).

## ROADMAP

Phases from the plan (phase 1 and the transactions/reports/booking pass above are built):

2. Wade's queue: approvals (recorded, not executed), month lock request. (Per-line booking is done via App Decisions.)
3. Julie's billing: invoice approve-and-send from the phone (built 2026-10-28, not yet live: needs the script deployed and `send_enabled`), payment received, unpaid list with names while online.
4. Receipts and mileage: photo receipts to Drive `Receipts/<year>/`, mileage owed (Stride stays the source).
5. Polish: reminders via the Bench briefing, home-screen install, offline cache with codes only.
Also open: a "month net" figure (the Dashboard tab publishes YTD only), tax-pack items on the Today screen.
