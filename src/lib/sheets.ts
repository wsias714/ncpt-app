// Sheets REST reader plus the app's write paths (appended rows on input tabs only).
// Per-session in-memory cache only: nothing is written to localStorage or IndexedDB.
// `Customer Codes` and `Client Roster` A:B are read separately, only when names are on, into memory only.
// The raw `Invoices`, `Journal`, `Customers`, `Payers` and `Review` tabs are never read.
// `App Outbox` (invoice emails, with recipients) is read like Customer Codes: names on only, memory only.
// `App Upcoming` (expected invoices, codes only) is read on its own, names on or off, so a missing tab (before the
// script first publishes it) cannot fail the main batch.
// `App Matches` (proposed deposit matches, codes only) is read on its own too: null when missing.
// `App Mileage` (mileage per upcoming visit and each patient's settings, codes only) is read on its own: null when missing.
// Feedback taps are appended to `App Feedback` (the typed note only).
// Writes are appended rows to five input tabs: `App Decisions` (bookings), `App Send` (invoice approvals),
// `App Approvals` (payroll run approve or revoke), `App Filings` (a filing recorded as done) and `App Mileage Set`
// (a mileage setting edit). The app pays, files and submits nothing; Python reads these rows at the next publish.
import { MILEAGE_SET_TAB, MILEAGE_TAB } from "./mileage.ts";
import { NEW_CLIENT_TAB } from "./newClient.ts";
import { MATCHES_TAB, statementYear, text, type Grid, type MatchChoice } from "./parse.ts";
import { FILINGS_TAB } from "./filings.ts";
import { INVOICE_DETAIL_TAB } from "./invoiceDetail.ts";
import { LINKS_TAB } from "./links.ts";
import { CODES_TAB, ROSTER_RANGE } from "./names.ts";
import { ONBOARDING_TAB } from "./onboarding.ts";
import { OUTBOX_TAB, SEND_TAB } from "./outbox.ts";
import { APPROVALS_TAB } from "./payroll.ts";
import { UPCOMING_TAB } from "./upcoming.ts";
import { WEEK_TAB } from "./week.ts";
import type { Who } from "./who.ts";

// Set at build time (repo variable VITE_SHEET_ID, or .env.local); deliberately not in the source.
export const SHEET_ID: string = (import.meta.env.VITE_SHEET_ID as string | undefined) ?? "";

export const TABS = [
  "App Summary", "App Transactions", "App Monthly", "App Invoices", "App Decisions",
  "P&L", "Balance Sheet", "Accounts",
  "App Clients", "App Deadlines", "App Payroll", "App Kits", "P&L 2025", "P&L 2024", "Balance Sheet 2025", "Balance Sheet 2024", // history years, from Wave's books
] as const;
export type Tab = (typeof TABS)[number];
export type Tabs = Record<Tab, Grid> & { [pastYearTab: string]: Grid };

const FIRST_LEDGER_YEAR = 2026;
/** Finished years with statement tabs of their own from our ledger: 2026 up to the year before the one on `P&L`. The full
 *  publish that turns `P&L` to a new year writes last year's tabs with it, so none is asked for before it exists. */
export function pastYears(pnl: Grid): string[] {
  const current = Number(statementYear(text(pnl[0]?.[0])));
  return Array.from({ length: Math.max(0, current - FIRST_LEDGER_YEAR) }, (_, i) => String(FIRST_LEDGER_YEAR + i));
}

const missingTab = (status: number) => status === 400 || status === 404; // anything else is a failed read, not an empty tab

export const DECISIONS_TAB = "App Decisions";

type Init = { method?: string; headers: Record<string, string>; body?: string };
type FetchFn = (url: string, init: Init) => Promise<Pick<Response, "ok" | "status" | "json">>;

export class AuthExpiredError extends Error {}

const VALUE_OPTS = "valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&majorDimension=ROWS";
const BASE = (sheetId: string) => `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;

export function batchUrl(sheetId: string, tabs: readonly string[]): string {
  const ranges = tabs.map((t) => "ranges=" + encodeURIComponent(t)).join("&");
  return `${BASE(sheetId)}/values:batchGet?${ranges}&${VALUE_OPTS}`;
}

export function tabUrl(sheetId: string, tab: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(tab)}?${VALUE_OPTS}`;
}

export function appendUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(DECISIONS_TAB + "!A:E")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

export function sendUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(SEND_TAB + "!A:E")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// [Kind, Ref, Fingerprint, Amounts (JSON), Action, Who, When]
export function approvalsUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(APPROVALS_TAB + "!A:G")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// [Code, After, Miles, Weekday, Who, When]: one mileage setting edit (latest row per Code+After+Weekday wins).
export function mileageSetUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(MILEAGE_SET_TAB + "!A:F")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// [Id, Period, Confirmation, Amount, Filed on, Method, Who, When, Note]
export function filingsUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(FILINGS_TAB + "!A:I")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// The new-client form (newClient.ts newClientRow): 12 cells, the script fills Result.
export function newClientUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(NEW_CLIENT_TAB + "!A:L")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// [Id, Kind, Text, When, Who, Device, Version]: one Feedback tap (feedbackRow.ts).
export const FEEDBACK_TAB = "App Feedback";
export function feedbackUrl(sheetId: string): string {
  return `${BASE(sheetId)}/values/${encodeURIComponent(FEEDBACK_TAB + "!A:G")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}

// [Entry, Account, Note, Who, When]. Account is a chart code (re-book) or IGNORE (Note = the reason, codes only).
// Column F (Status) is left blank: Python writes it back after each build.
export function decisionRow(entry: string, account: string, note: string, who: Who, now: Date = new Date()): string[] {
  const acct = account.trim().toUpperCase() === "IGNORE" ? "IGNORE" : account.trim(); // uppercase, to match the published code
  return [entry, acct, note.trim(), who, now.toISOString()];
}

// A deposit match answered from the app: [match:<Match id>, APPROVE | REJECT, Note, Who, When] on App Decisions
// (the same appendDecision writer). Python fills column F (Status); the app never writes it.
export function matchDecisionRow(matchId: string, choice: MatchChoice, note: string, who: Who, now: Date = new Date()): string[] {
  return [`match:${matchId.trim()}`, choice, note.trim(), who, now.toISOString()];
}

export function createReader(
  getToken: () => string | null,
  fetchFn: FetchFn = (u, i) => fetch(u, i),
  sheetId: string = SHEET_ID,
) {
  let cache: Tabs | null = null; // session memory only
  const auth = () => {
    const token = getToken();
    if (!token) throw new AuthExpiredError("Not signed in");
    return { Authorization: `Bearer ${token}` };
  };
  return {
    async read(force = false): Promise<Tabs> {
      if (cache && !force) return cache;
      const headers = auth();
      const out = {} as Tabs;
      const res = await fetchFn(batchUrl(sheetId, TABS), { headers });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      if (res.ok) {
        const body = (await res.json()) as { valueRanges?: { values?: Grid }[] };
        TABS.forEach((t, i) => { out[t] = body.valueRanges?.[i]?.values ?? []; });
      } else if (res.status === 400) {
        // A tab that is not published yet fails the whole batch: read tab by tab, missing = empty.
        for (const t of TABS) {
          const r = await fetchFn(tabUrl(sheetId, t), { headers });
          if (r.status === 401) throw new AuthExpiredError("Sign-in expired");
          if (!r.ok && !missingTab(r.status)) throw new Error(`Sheets read failed (${r.status})`);
          out[t] = r.ok ? (((await r.json()) as { values?: Grid }).values ?? []) : [];
        }
      } else {
        throw new Error(`Sheets read failed (${res.status})`);
      }
      const past = pastYears(out["P&L"]).flatMap((y) => [`P&L ${y}`, `Balance Sheet ${y}`]);
      if (past.length) { // on its own: a problem here leaves a past year out of the list, never the current books
        const r = await fetchFn(batchUrl(sheetId, past), { headers });
        if (r.status === 401) throw new AuthExpiredError("Sign-in expired");
        const ranges = r.ok ? ((await r.json()) as { valueRanges?: { values?: Grid }[] }).valueRanges : undefined;
        past.forEach((t, i) => { out[t] = ranges?.[i]?.values ?? []; });
      }
      cache = out;
      return out;
    },
    // Runtime-only name lookup: one tab, header [Customer, Code]. Missing tab = empty (codes shown).
    async readCustomerCodes(): Promise<Grid> {
      const res = await fetchFn(tabUrl(sheetId, CODES_TAB), { headers: auth() });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      return res.ok ? (((await res.json()) as { values?: Grid }).values ?? []) : [];
    },
    // Runtime-only name lookup fallback: columns A:B only, header [Code, Customer]. Missing tab = empty.
    async readClientRoster(): Promise<Grid> {
      const res = await fetchFn(tabUrl(sheetId, ROSTER_RANGE), { headers: auth() });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      return res.ok ? (((await res.json()) as { values?: Grid }).values ?? []) : [];
    },
    // Runtime-only: invoice emails awaiting approval. Missing tab = empty; a failed read throws, so it never looks like "nothing waiting".
    async readOutbox(): Promise<Grid> {
      const res = await fetchFn(tabUrl(sheetId, OUTBOX_TAB), { headers: auth() });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      if (!res.ok && !missingTab(res.status)) throw new Error(`Sheets read failed (${res.status})`);
      return res.ok ? (((await res.json()) as { values?: Grid }).values ?? []) : [];
    },
    // Expected invoices for the next 7 days (codes only). Missing tab = empty; a failed read throws ("could not load").
    async readUpcoming(): Promise<Grid> {
      const res = await fetchFn(tabUrl(sheetId, UPCOMING_TAB), { headers: auth() });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      if (!res.ok && !missingTab(res.status)) throw new Error(`Sheets read failed (${res.status})`);
      return res.ok ? (((await res.json()) as { values?: Grid }).values ?? []) : [];
    },
    // Line items and PDF links for DRAFT invoices (codes only). Missing tab = empty; a failed read throws.
    async readInvoiceDetail(): Promise<Grid> {
      const res = await fetchFn(tabUrl(sheetId, INVOICE_DETAIL_TAB), { headers: auth() });
      if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
      if (!res.ok && !missingTab(res.status)) throw new Error(`Sheets read failed (${res.status})`);
      return res.ok ? (((await res.json()) as { values?: Grid }).values ?? []) : [];
    },
    // Generated tabs, codes only, that may not exist yet: missing = null (nothing shown). A failed read throws, so the
    // screen says it could not load instead of looking empty.
    // Proposed deposit matches.
    async readMatches(): Promise<Grid | null> { return readGenerated(MATCHES_TAB); },
    // Clients that need a person.
    async readOnboarding(): Promise<Grid | null> { return readGenerated(ONBOARDING_TAB); },
    // Mileage per upcoming visit and each patient's settings.
    async readMileage(): Promise<Grid | null> { return readGenerated(MILEAGE_TAB); },
    // Who a calendar event can be linked to, and the links in force (codes only).
    async readLinks(): Promise<Grid | null> { return readGenerated(LINKS_TAB); },
    // The next days as stops with drive times (codes only).
    async readWeek(): Promise<Grid | null> { return readGenerated(WEEK_TAB); },
    // Writes: one appended row on App Decisions (a booking), App Send (an invoice approval), App Approvals
    // (a payroll run approve/revoke), App Filings (a filing recorded as done) or App Mileage Set (a mileage edit).
    async appendDecision(row: string[]): Promise<void> { return append(appendUrl(sheetId), row); },
    async appendSend(row: string[]): Promise<void> { return append(sendUrl(sheetId), row); },
    async appendNewClient(row: string[]): Promise<void> { return append(newClientUrl(sheetId), row); },
    async appendApproval(row: string[]): Promise<void> { return append(approvalsUrl(sheetId), row); },
    async appendFiling(row: string[]): Promise<void> { return append(filingsUrl(sheetId), row); },
    async appendMileageSet(row: string[]): Promise<void> { return append(mileageSetUrl(sheetId), row); },
    async appendFeedback(row: string[]): Promise<void> { return append(feedbackUrl(sheetId), row); },
    clear(): void { cache = null; },
  };
  async function readGenerated(tab: string): Promise<Grid | null> {
    const res = await fetchFn(tabUrl(sheetId, tab), { headers: auth() });
    if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
    if (missingTab(res.status)) return null;
    if (!res.ok) throw new Error(`Sheets read failed (${res.status})`);
    return ((await res.json()) as { values?: Grid }).values ?? [];
  }
  async function append(url: string, row: string[]): Promise<void> {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ values: [row] }),
    });
    if (res.status === 401) throw new AuthExpiredError("Sign-in expired");
    if (!res.ok) throw new Error(`Could not save (${res.status})`);
  }
}
