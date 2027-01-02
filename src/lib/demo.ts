// Dev-server only (`npm run dev`, ?demo=1): renders the app from the made-up fixtures with no sign-in,
// for visual checks. import.meta.env.DEV is false in the production build, so this never ships active.
// Demo mode never writes anywhere: every append is skipped and only remembered for the session.
// Extra switches for checking states: &payroll=block (a check blocks Approve), &payroll=none and &kits=none (tab not published),
// &upcoming=none (App Upcoming not published yet), &outbox=on (show the made-up email previews even with names off;
// by default demo mirrors the real app, where previews need Names on).
// &who=Julie|Wade opens as that person (Wade by default), &who=none starts at "Who is this?". &fake=1 shows obviously invented
// names (nothing is fetched). &fail=visits,emails,deposits,clients,mileage makes those lists fail to load; &fail=save makes every
// save fail; &slow=1 makes a save take 3 seconds. &request=failed: earlier requests that did not go through. &clear=1: nothing to do.
import {
  accountsFixture, bsFixture, clientsFixture, deadlinesFixture, decisionsFixture, decisionsWithStatusFixture, invoicesFixture, kitDeadlinesFixture,
  kitsFixture, monthlyFixture, outboxFixture, payrollBlockedFixture, payrollFixture, pnlFixture, summaryFixture, txFixture, txIgnoredRows,
} from "./fixtures.ts";
import { MATCHES_HEAD, type Grid } from "./parse.ts";
import type { NameMap } from "./names.ts";
import type { Tabs } from "./sheets.ts";
import { INVOICE_DETAIL_HEAD } from "./invoiceDetail.ts";
import { LINKS_HEAD } from "./links.ts";
import { addDays, md, UPCOMING_HEAD } from "./upcoming.ts";
import { WEEK_HEAD } from "./week.ts";
import type { Who } from "./who.ts";

export const demoActive = (search: string): boolean => import.meta.env.DEV && new URLSearchParams(search).has("demo");

export const demoTabs: Tabs = {
  "App Summary": summaryFixture,
  "App Transactions": [...txFixture, ...txIgnoredRows],
  "App Monthly": monthlyFixture,
  "App Invoices": invoicesFixture,
  "App Decisions": [...decisionsFixture, ...decisionsWithStatusFixture.slice(1, 3)],
  "P&L": pnlFixture,
  "Balance Sheet": bsFixture,
  "Accounts": accountsFixture,
  "App Clients": clientsFixture,
  "App Deadlines": [...deadlinesFixture, ...kitDeadlinesFixture.slice(1)],
  "App Payroll": payrollFixture,
  "App Kits": kitsFixture,
  "P&L 2025": pnlFixture, "P&L 2024": [], "Balance Sheet 2025": bsFixture, "Balance Sheet 2024": [], // fixtures stand in for a past year
};

/** Made-up App Invoices (10 columns) dated around `today`, so every Invoices section has something in it. */
export function demoInvoices(today: string): Grid {
  const d = (n: number) => addDays(today, n);
  return [
    ["Number", "Code", "Invoice date", "Due", "Total", "Status", "Source", "Paid on", "Deposit", "Email draft"],
    ["9101", "Customer A", d(-1), d(-1), 200, "DRAFT", "ncpt-books", "", "", "Y"],
    ["9102", "Customer B", d(-2), d(-2), 450, "DRAFT", "ncpt-books", "", "", "Y"],
    ["9103", "Customer F", d(-1), d(-1), 200, "DRAFT", "ncpt-books", "", "", "N"],
    ["9104", "Customer C", d(-31), d(0), 1350, "SENT", "ncpt-books", "", "", "N"],
    ["9105", "Customer D", d(-9), d(-9), 200, "ISSUED", "ncpt-books", "", "", "N"],
    ["9106", "Customer E", d(-50), d(-20), 600, "SENT", "wave", "", "", "N"],
    ["9107", "Customer A", d(-20), d(-20), 900, "PAID", "wave", d(-12), `${md(d(-12))} $899.50 + ${md(d(-12))} $0.50`, "N"],
    ["9108", "Customer B", d(-30), d(-30), 400, "PAID", "wave", d(-4), "cash", "N"],
    ["9109", "Customer C", d(-3), d(-3), 200, "VOID", "ncpt-books", "", "", "N"],
  ];
}

/** Made-up App Upcoming rows in every State, Pacific times, around `today`. */
export function demoUpcoming(today: string): Grid {
  const d = (n: number) => addDays(today, n);
  const t = (n: number, hm: string) => `${d(n)}T${hm}-08:00`;
  const pub = new Date().toISOString();
  const month = today.slice(0, 7);
  const monthEnd = addDays(addDays(month + "-01", 32).slice(0, 7) + "-01", -1);
  // made-up note checks: past visits filed (one with a blank vital, one missing), today's and later ones not yet
  const visit = (code: string, date: string, f = "BP,HR,O2,Subjective,Assessment", a = 1) => {
    const over = date < today ? 1 : 0;
    return { d: date, c: code, o: over, n: over && f ? 1 : 0, id: over && f ? "demo-note-doc" : "", f: over ? f : "", a };
  };
  const one = (code: string, s: string) =>
    JSON.stringify([visit(code, s.slice(0, 10), code === "Customer A" ? "" : "BP,HR,Subjective,Assessment", code === "Customer E" ? 0 : 1)]);
  const row = (key: string, code: string, billing: string, s: string, e: string, hours: string, visits: string, amount: string,
    state: string, number = "", note = "", fp = "fp-" + key, notes = one(code, s), pdf = "", email = "") =>
    [key, code, billing, s, e, hours, visits, amount, s.slice(0, 10), e, state, number, note, fp, pub, notes, pdf, email];
  return [
    [...UPCOMING_HEAD],
    row("V-demo-1", "Customer A", "per_visit", t(-1, "09:00"), t(-1, "10:30"), "1.5", "1", "300.00", "READY", "", "No visit note yet"),
    row("V-demo-2", "Customer F", "per_visit", t(-1, "15:00"), t(-1, "16:00"), "1", "1", "200.00", "DRAFTED", "9103"),
    row("V-demo-noemail", "Customer F", "none", t(-1, "13:00"), t(-1, "14:00"), "1", "1", "200.00", "DRAFTED", "9199", "", "fp-noemail", one("Customer F", t(-1, "13:00")), "https://example.com/invoice-9199.pdf", "N"),
    row("V-demo-3", "Customer C", "at_visit", t(0, "08:00"), t(0, "09:00"), "1", "1", "200.00", "READY", "", "Hand it over at the visit, then Mark issued"),
    row("V-demo-4", "Customer D", "per_visit", t(0, "18:00"), t(0, "19:00"), "1", "1", "200.00", "UPCOMING"),
    row("V-demo-5", "Customer E", "per_visit", t(1, "11:30"), t(1, "13:00"), "1.5", "1", "300.00", "UPCOMING", "", "Customer inactive: turn it on in Customers before billing"),
    row("V-demo-6", "Customer G", "per_visit", t(2, "10:00"), t(2, "11:00"), "1", "1", "200.00", "WAVE", "", "Before the start date: bill in Wave"),
    row("V-demo-7", "Customer A", "per_visit", t(3, "09:00"), t(3, "10:00"), "1", "1", "200.00", "SENT", "9110"),
    row("V-demo-8", "Customer D", "at_visit", t(4, "14:00"), t(4, "15:00"), "1", "1", "200.00", "ISSUED", "9111"),
    row("V-demo-9", "Customer H", "per_visit", t(5, "16:00"), t(5, "17:00"), "1", "1", "200.00", "PAID", "9112"),
    row("V-demo-10", "Customer A", "per_visit", t(9, "09:00"), t(9, "10:00"), "1", "1", "200.00", "UPCOMING"),
    [`M-${month}-CustomerB`, "Customer B", "monthly", `${month}-02T09:00-08:00`, `${monthEnd}T10:30-08:00`, "4.5", "3", "1012.50", `${month}-01`,
      `${monthEnd}T10:30-08:00`, "UPCOMING", "", `3 of 5 visits, 4.5 h, $1,012.50 so far, ready ${Number(monthEnd.slice(5, 7))}/${Number(monthEnd.slice(8))}; 2 without a visit note yet`,
      "fp-monthly-b", pub, JSON.stringify([visit("Customer B", d(-8)), visit("Customer J", d(-8), "Subjective,Assessment"), visit("Customer B", d(-5), "none"), visit("Customer B", d(-1), "")])],
    [`M-${month}-CustomerL`, "Customer L", "monthly", `${month}-04T11:00-08:00`, `${monthEnd}T12:00-08:00`, "2", "2", "400.00", `${month}-01`,
      `${monthEnd}T12:00-08:00`, "UPCOMING", "", `2 of 4 visits, 2 h, $400 so far, ready ${Number(monthEnd.slice(5, 7))}/${Number(monthEnd.slice(8))}`,
      "fp-monthly-l", pub, ""],
    ["U-demo-1", "Customer M", "", t(-5, "16:30"), t(-5, "17:30"), "", "1", "", "", "", "UNLINKED", "", "", "fp-u1", pub, ""],
    ["U-demo-2", "", "", t(-3, "15:30"), t(-3, "16:30"), "", "1", "", "", "", "UNLINKED", "", "", "fp-u2", pub, ""],
  ];
}

const param = (search: string, key: string): string => new URLSearchParams(search).get(key) ?? "";
const has = (search: string, key: string, value: string): boolean => param(search, key).split(",").includes(value);
const DAY = 86_400_000;
const span = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** Moves every ISO date in a fixture by the same number of days, so the demo reads as today's whenever it is opened. */
const shift = (g: Grid, days: number): Grid => g.map((r) => r.map((c) => (typeof c === "string" ? c.replace(/\b20\d\d-\d\d-\d\d\b/g, (d) => addDays(d, days)) : c)));
const FIXTURE_TODAY = "2030-03-15"; // the as-of date the bank and summary fixtures were written for

function demoBank(today: string): Pick<Tabs, "App Transactions" | "App Decisions" | "App Summary" | "App Monthly"> {
  const move = (g: Grid) => shift(g, span(FIXTURE_TODAY, today));
  const month = (n: number) => { const i = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; };
  const money: [number, number, number, number][] = [[-14, 3000, 900, 1000], [-13, 2500, 700, 0], [-12, 3300, 1000, 0], [-6, 5100, 1000, 0], [-5, 5000, 3500, 2050], [-4, 6300, 1100, 0], [-3, 5900, 1200, 0], [-2, 6800, 3500, 2250], [-1, 5400, 1100, 0], [0, 3600, 840, 400]];
  const [head, ...txs] = [...move([...txFixture, ...txIgnoredRows])];
  return {
    "App Transactions": [head,
      ["bank:d1", addDays(today, -2), "Checking", -12.5, "MYSTERY CHARGE 0117", "", "", "review", "tiller", ""],
      ["bank:d2", addDays(today, -6), "Card", -18, "HARBOR PARKING 22", "", "", "review", "tiller", ""],
      ["bank:d3", addDays(today, -8), "Checking", 25, "SAVINGS TRANSFER 0002", "", "", "review", "tiller", ""],
      ...txs].sort((a, b) => String(b[1] === "Date" ? "9" : b[1]).localeCompare(String(a[1] === "Date" ? "9" : a[1]))),
    "App Decisions": [["Entry", "Account", "Note", "Who", "When", "Status"], ...move([...decisionsFixture, ...decisionsWithStatusFixture.slice(1, 3)]).slice(1),
      ["bank:d3", "IGNORE", "", "Wade", `${addDays(today, -1)}T18:00:00.000Z`, "rejected: say why it is ignored"]],
    "App Summary": summaryFixture.map((r) => (r[0] === "as_of" ? [r[0], today, r[2]] : r[0] === "built" ? [r[0], `${today}T06:00`, r[2]] : r[0] === "mileage_due" ? [r[0], addDays(today, 17), r[2]]
      : r[0] === "last_closed_month" ? [r[0], month(-2), r[2]] : r[0] === "close_blockers" ? [r[0], `${month(-1)}: bank rec off by 12.00; ${month(-1)}: payroll residue`, r[2]] : r)),
    "App Monthly": [monthlyFixture[0], ...money.map(([n, inc, exp, wages], k) => [month(n), inc, exp, inc - exp, inc - exp + 100, 7000 + k * 320, 900 + k * 60, 80 + k * 20, wages, wages ? 50 : 0])],
  };
}

/** Made-up deadlines in every state, around `today`, with the periods the kit and payroll fixtures use. */
export function demoDeadlines(today: string): Grid {
  const d = (n: number) => addDays(today, n);
  const row = (id: string, title: string, kind: string, period: string, left: number | null, state: string, method: string, level: string, x: { blocker?: string; verify?: string; note?: string; raw?: string } = {}) =>
    [id, title, "NCPT", kind, period, left === null ? "" : d(left), x.raw ?? (left === null ? "" : d(left)), x.raw ? "yes" : "", left ?? "", state, x.blocker ?? "", method, level, x.verify ?? "", "", x.note ?? ""];
  return [
    deadlinesFixture[0],
    row("X1", "Workers comp audit form", "insurance", "2026", -3, "open", "Insurer portal", "state"),
    row("X2", "Form 940 FUTA deposit Q3", "payroll", "2026Q3", 1, "blocked", "EFTPS", "federal", { blocker: "Waiting on the Q3 wage report", note: "Only if over $500" }),
    row("X3", "Form 941 Q3", "payroll", "2026Q3", -40, "done", "E-file", "federal"),
    row("X4", "DE 9 and DE 9C Q3", "payroll", "2026Q3", 5, "done", "e-Services", "state"),
    row("X5", "Q4 payroll deposit", "payroll", "2026Q4", -1, "blocked", "EFTPS", "federal", { blocker: "Q4 payroll not run yet" }),
    row("X6", "Business license renewal", "license", "2027", 6, "open", "City portal", "local"),
    row("X7", "Professional liability renewal", "insurance", "2027", 6, "verify", "Insurer portal", "state", { verify: "Confirm the renewal date with the carrier" }),
    row("X8", "W-2 and W-3", "payroll", "2026", 34, "open", "SSA Business Services", "federal"),
    row("X9", "1099-NEC filing", "payroll", "2026", 34, "verify", "IRIS", "federal", { verify: "Threshold for tax year 2026 is $2,000 (confirm)" }),
    row("X10", "Sales tax permit review", "license", "", null, "undated", "", "state", { verify: "Confirm whether the permit applies" }),
    row("X11", "Form 944 annual payroll return", "payroll", "2026", 33, "exempt", "", "federal", { note: "Files 941 quarterly instead" }),
    row("X12", "S corporation return", "tax", "2026", 110, "open", "E-file", "federal"),
    row("F1", "Form 941 Q4", "filing", "2026Q4", 34, "open", "TaxBandits", "federal", { raw: d(33) }),
    row("F2", "Federal tax deposit Q4", "payment", "2026Q4", 17, "blocked", "EFTPS", "federal", { blocker: "Q4 payroll not run yet" }),
    row("F3", "Form 940 (FUTA)", "filing", "2026", 34, "open", "TaxBandits", "federal"),
    row("F4", "W-2 / W-3 (Julie)", "filing", "2026", 34, "open", "SSA Business Services", "federal"),
    row("C1", "DE 9 Q4", "filing", "2026Q4", 34, "open", "EDD e-Services", "state"),
    row("C2", "DE 9C Q4", "filing", "2026Q4", 34, "open", "EDD e-Services", "state"),
    row("C3", "EDD deposit Q4", "payment", "2026Q4", 34, "open", "EDD e-Services", "state"),
    row("I1", "Quarterly payroll run", "payment", "2026Q4", -7, "open", "Payroll tracker", "internal"),
  ];
}

function demoPayroll(search: string, today: string): Grid {
  const pick = param(search, "payroll");
  if (pick === "none") return [];
  const to: Record<string, string> = { "2026-12-22": addDays(today, -7), "2026-12-31": addDays(today, -1), "2027-01-15": addDays(today, 17), "2027-02-01": addDays(today, 34), "2027-01-08": addDays(today, -4) };
  const g = (pick === "block" ? payrollBlockedFixture : payrollFixture).map((r) => r.map((c) => (typeof c === "string" ? c.replace(/\b20\d\d-\d\d-\d\d\b/g, (x) => to[x] ?? x) : c)));
  return !["approved", "stale", "revoked"].includes(pick) ? g
    : g.map((r) => (r[0] === "meta" && r[1] === "approval" ? ["meta", "approval", "Approval", "", "", pick, pick === "revoked" ? "Revoked by Wade" : "Approved by Wade"] : r));
}

export function demoTabsFor(search: string, today: string): Tabs {
  const year = today.slice(0, 4), statement = (g: Grid, from: string, y: string) => g.map((r) => r.map((c) => (typeof c === "string" ? c.replaceAll(from, y) : c)));
  const bank = demoBank(today);
  const tabs: Tabs = {
    ...demoTabs, ...bank,
    "App Invoices": demoInvoices(today).concat([["9114", "Customer L", addDays(today, -1), addDays(today, 29), 250, "DRAFT", "ncpt-books", "", "", "Y"]]),
    "App Clients": shift(clientsFixture, 0).map((r, i) => (i && typeof r[0] === "string" ? [r[0].replace("2030", year).replace("2029", String(Number(year) - 1)), ...r.slice(1)] : r)),
    "App Deadlines": demoDeadlines(today),
    "App Payroll": demoPayroll(search, today),
    "App Kits": param(search, "kits") === "none" ? [] : kitsFixture,
    "P&L": statement(pnlFixture, "2030", year), "Balance Sheet": statement(bsFixture, "2030", year),
    "P&L 2025": pnlFixture, "Balance Sheet 2025": bsFixture,
  };
  return param(search, "clear") !== "1" ? tabs : {
    ...tabs, "App Deadlines": tabs["App Deadlines"].filter((r) => !["X1", "X5", "X6", "X7", "I1"].includes(String(r[0]))), "App Payroll": [], "App Kits": [],
    "App Transactions": tabs["App Transactions"].filter((r) => r[7] !== "review"), "App Invoices": tabs["App Invoices"].filter((r) => r[5] !== "DRAFT"),
    "App Summary": tabs["App Summary"].map((r) => (r[0] === "close_blockers" ? [r[0], "none", ""] : r)),
  };
}

/** Made-up App Matches (a high and a low confidence proposal, plus a validated one that must not be listed). Demo writes nothing. */
export function demoMatches(today: string): Grid {
  const d = (n: number) => addDays(today, n);
  return [
    [...MATCHES_HEAD],
    ["demo-m1", d(-1), 1350, "zelle", "high", "Customer C", "9104", 1350, "", "proposed", "Amount equals the invoice total and the payer matches earlier payments.", ""],
    ["demo-m2", d(-2), 200.5, "mobile_deposit", "low", "Customer D", "9105", 200, "+0.50", "proposed", "Amount is close to the invoice total; the payer is new.", "Customer E: 9106; Customer A: 9102"],
    ["demo-m3", d(-5), 899.5, "check", "high", "Customer A", "9107", 900, "-0.50", "validated", "Matches the invoice note.", ""],
  ];
}

export const demoMatchesFor = (search: string, today: string): Grid =>
  param(search, "matches") === "none" || param(search, "clear") === "1" ? [] : [...demoMatches(today),
    ["demo-m4", addDays(today, -3), 800, "zelle", "medium", "Customer E", "9106+9105", 800, "", "proposed", "Amount equals the two invoices together; one payer on the deposit.", "Customer C: 9104"]];

export function demoUpcomingFor(search: string, today: string): Grid {
  if (param(search, "upcoming") === "none") return [];
  const g = demoUpcoming(today), old = new Date(Date.now() - DAY).toISOString();
  const more = (key: string, code: string, state: string, number: string, fp: string) =>
    [key, code, "per_visit", `${addDays(today, -1)}T11:00-08:00`, `${addDays(today, -1)}T12:00-08:00`, "1", "1", "200.00", addDays(today, -1), "", state, number, "", fp, old,
      JSON.stringify([{ d: addDays(today, -1), c: code, o: 1, n: 1, id: "demo-note-doc", f: "BP,HR,O2,Subjective,Assessment", a: 1 }])];
  if (param(search, "clear") === "1") {
    return g.filter((r) => ["State", "UPCOMING", "WAVE", "SENT", "ISSUED", "PAID"].includes(String(r[10])))
      .map((r) => r.map((c, i) => (i === 15 && typeof c === "string" ? c.replaceAll('"a":0', '"a":1') : c)));
  }
  return [...g, more("V-demo-11", "Customer L", "DRAFTED", "9113", "fp-11"), more("V-demo-12", "Customer M", "READY", "", "")];
}

export function demoLinksFor(search: string, today: string): Grid {
  if (param(search, "upcoming") === "none") return [];
  const t = (n: number, hm: string) => `${addDays(today, n)}T${hm}-08:00`;
  const clients = ["A", "B", "C", "D", "E", "F", "M"].map((c) => ["CLIENT", "", `Customer ${c}`, "", "", "", c === "M" ? "" : "200", ""]);
  clients.push(["CLIENT", "", "Customer P", "PROSPECT", "", "", "200", ""]);
  return [[...LINKS_HEAD], ...clients, ["LINK", "U-demo-0", "Customer C", "LINK", t(-8, "10:00"), t(-8, "11:00"), "", ""],
    ["LINK", "U-demo-p", "Customer P", "PROSPECT", t(-4, "16:30"), t(-4, "17:00"), "", ""],
    ["ADDRESS", "U-demo-a", "Customer B", "ONFILE", t(12, "09:00"), t(12, "10:00"), "", ""],
    ["ADDRESS", "U-demo-b", "", "", t(19, "14:00"), t(19, "15:00"), "", ""]];
}

/** Made-up App Week: a day with a tight gap and a couple seen together, an unlinked entry, a missing address, a cancellation. */
export function demoWeekFor(search: string, today: string): Grid {
  if (param(search, "upcoming") === "none") return [];
  const pub = new Date().toISOString();
  const row = (n: number, from: string, to: string, codes: string, kind: string, minutes = "", miles = "", problem = "") =>
    [addDays(today, n), from && `${addDays(today, n)}T${from}-08:00`, to && `${addDays(today, n)}T${to}-08:00`, codes, kind, minutes, miles, problem, pub];
  const home = (n: number, minutes: string, miles: string) => row(n, "", "", "", "HOME", minutes, miles);
  return [[...WEEK_HEAD],
    row(0, "08:00", "09:00", "Customer C", "VISIT", "18", "7.2"), row(0, "18:00", "19:00", "Customer D", "VISIT", "26", "11.4"), home(0, "31", "14"),
    row(1, "10:30", "11:30", "Customer D, Customer BL", "VISIT", "38", "18.4"), row(1, "11:45", "13:00", "Customer E", "VISIT", "32", "16"), home(1, "24", "9.8"),
    row(2, "10:00", "11:00", "Customer G", "VISIT", "22", "8.5"), row(2, "14:00", "15:00", "Customer B", "VISIT", "14", "5"), home(2, "25", "10"),
    row(3, "09:00", "10:00", "Customer A", "VISIT", "", "", "NO_ADDRESS"), row(3, "12:00", "13:00", "Customer H", "VISIT"), home(3, "20", "8"),
    row(4, "14:00", "15:00", "Customer D", "CANCELLED"), row(5, "16:00", "17:00", "Customer H", "VISIT", "44", "21.3"), home(5, "41", "21.3")];
}

export const demoOnboardingFor = (search: string): Grid => (param(search, "clear") === "1" ? [] : [["Code", "Status", "Needs"], ["Customer M", "New", "confirm new client; rate and billing"]]);

/** Made-up App Mileage: a counted day with a visit that could go home first, and a day waiting on an address. */
export function demoMileage(today: string): Grid {
  const row = (key: string, code: string, n: number, time: string, miles: string, missing = "", home = "", can = "") => ["visit", key, code, addDays(today, n), time, miles, missing, home, can];
  return [["Kind", "Key", "Code", "Date", "Time", "Miles", "Missing", "Home first", "Can go home"],
    row("V-demo-1", "Customer A", -1, "09:00", "8.2"), row("V-demo-2", "Customer F", -1, "15:00", "16.4", "", "", "yes"), row("V-demo-0", "Customer C", -4, "10:00", "12.5", "", "yes", "yes"),
    row("V-demo-9", "Customer E", -3, "11:30", "", "Customer E NO_LOCATION")];
}

export const demoWho = (search: string): Who | null => (param(search, "who") === "none" ? null : param(search, "who") === "Julie" ? "Julie" : "Wade");
export type DemoList = "visits" | "emails" | "deposits" | "clients" | "mileage" | "save";
export const demoFails = (search: string, list: DemoList): boolean => demoActive(search) && has(search, "fail", list);
export const demoRequestFailed = (search: string): boolean => demoActive(search) && param(search, "request") === "failed";
/** Stands in for a save in demo mode: nothing is written. */
export async function demoSave(search: string): Promise<void> {
  if (param(search, "slow") === "1") await new Promise((r) => setTimeout(r, 3000));
  if (demoFails(search, "save")) throw new Error("Could not save (500)");
}

/** Obviously invented names, for checking the layout with names on. Nothing is fetched. */
export const demoFakeNames = (search: string): NameMap | null => (!demoActive(search) || param(search, "fake") !== "1" ? null : new Map([
  ["Customer A", "Marguerite Oakhurst"], ["Customer B", "Percival Thornbury"], ["Customer C", "Eleanor & Theodore Whitcombe-Featherstonehaugh"],
  ["Customer D", "Desmond Fairweather"], ["Customer E", "Philippa Stonebridge"], ["Customer F", "Ignatius Bellweather"], ["Customer G", "Cordelia Marsh"],
  ["Customer H", "Ambrose Penhallow"], ["Customer J", "Rosalind Achterberg"], ["Customer L", "Beatrix Holloway"], ["Customer M", "Clementine Farrow"], ["Customer V", "Winifred Ashdown"],
]));

/** The made-up emails, dated around today; with nothing to do, only the sent one. */
export function demoOutboxFor(search: string, today: string): Grid {
  const us = (iso: string) => `${md(iso)}/${iso.slice(0, 4)}`;
  const prepared = demoRequestFailed(search) ? new Date().toISOString() : `${addDays(today, -1)}T08:00:00Z`;
  const [head, ...rows] = outboxFixture;
  return [head, ...rows.filter((r) => param(search, "clear") !== "1" || r[12] !== "READY").map((r) => {
    const n = r[12] === "SENT" ? -9 : r[0] === "9102" ? -2 : -1, c = [...r];
    c[2] = addDays(today, n); c[3] = addDays(today, n + 30); c[11] = String(r[11]).replace(/^\S+/, us(addDays(today, n))); c[14] = prepared;
    return c;
  })];
}
export const demoOutboxOn = (search: string, namesOn: boolean): boolean => namesOn || new URLSearchParams(search).get("outbox") === "on";

/** Made-up App Invoice Detail: drafts, open, and paid history with lines (9108 intentionally omitted for "no lines"). */
export function demoInvoiceDetail(): Grid {
  return [
    [...INVOICE_DETAIL_HEAD],
    ["9199", JSON.stringify([{ description: "Physical therapy session", quantity: 1, unit_price: 200 }]), "https://example.com/invoice-9199.pdf", "Not delivered yet"],
    ["9101", JSON.stringify([{ description: "Physical therapy treatment", quantity: 1, unit_price: 200 }]), "https://drive.example.com/9101"],
    ["9107", JSON.stringify([{ description: "Physical therapy evaluation", quantity: 1, unit_price: 250 }, { description: "Physical therapy treatment", quantity: 3.25, unit_price: 200 }]), "https://drive.example.com/9107", "Handed over 12/30"],
  ];
}
