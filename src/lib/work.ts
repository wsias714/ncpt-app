// Who has what to do, and where each thing stands. Every item in the app becomes ONE entry with one owner (lane) and one
// part: "needs" (a person has to act), "waiting" (it waits for a visit, a payment, a date or an update) or "closed".
// Screens, index, headings, bottom bar, rail and Menu all count the same lists from `view`, so two counts cannot differ.
// Presentation only: nothing here writes, and either person can still act on anything. Pure and tested (work.test.ts).
import type { Deadline } from "./deadlines.ts";
import { canCheckOff } from "./filings.ts";
import { deadlinesForKit, failingTies, kitForDeadline, type Kit } from "./kits.ts";
import type { AppLink, LinkClient, NoAddress } from "./links.ts";
import type { OnboardingRow } from "./onboarding.ts";
import { canApprove, notDone, type MarkAction, type OutboxItem, type OutboxRequest } from "./outbox.ts";
import {
  daysBetween, invoiceStats, isOpen, isPending, matchAnswer, needsBooking, proposedMatches, rejection,
  type ArItem, type Decision, type Match, type MatchChoice, type Tx,
} from "./parse.ts";
import type { ApprovalAction, Leg, PayrollRun } from "./payroll.ts";
import { addressMissing, canCreate, isMonthly, todoList, type UpcomingRow, type VisitNote } from "./upcoming.ts";
import type { Who } from "./who.ts";

export type Lane = Who;
export type Part = "needs" | "waiting" | "closed";
/** Screens that carry work, by their App screen name: ar = Invoices, deadlines = Due, tx = Books. */
export type WorkScreen = "today" | "ar" | "deadlines" | "payroll" | "kits" | "tx";
export const WORK_SCREENS: readonly WorkScreen[] = ["today", "ar", "deadlines", "payroll", "kits", "tx"];

export type Kind = "visit" | "mail" | "draft" | "address" | "unlinked" | "linked" | "prospect" | "owed" | "paid"
  | "match" | "deadline" | "run" | "leg" | "kit" | "bank" | "blocker" | "client";

/** The one place that says whose work a kind is (Wade, 2026-12-29). It separates lists, it never restricts. */
export const OWNER: Record<Kind, Lane> = {
  visit: "Julie", mail: "Julie", draft: "Julie", address: "Julie", unlinked: "Julie", linked: "Julie", prospect: "Julie", owed: "Julie", paid: "Julie",
  match: "Wade", deadline: "Wade", run: "Wade", leg: "Wade", kit: "Wade", bank: "Wade", blocker: "Wade", client: "Wade",
};
export const otherLane = (who: Lane): Lane => (who === "Julie" ? "Wade" : "Julie");
/** Whose screen it mostly is: that person always sees the three parts there, even when they are empty. */
export const homeLane = (s: WorkScreen, who: Lane): Lane => (s === "today" ? who : s === "ar" ? "Julie" : "Wade");

export type NeedsGroup = "visitToday" | "mails" | "visits" | "drafts" | "links" | "run" | "legs" | "deadlines" | "kits" | "deposits" | "bank" | "outside";
export type WaitingGroup = "payment" | "goout" | "prospects" | "visit" | "first" | "date" | "forbank" | "hourly" | "nodate" | "later";
export type ClosedGroup = "paid" | "emails" | "billed" | "linked" | "lines" | "approval" | "cleared" | "filed" | "done" | "exempt";
export type Group = NeedsGroup | WaitingGroup | ClosedGroup;

export type VisitState = "create" | "retry" | "nokey" | "requested" | "coming" | "month" | "wave" | "drafted" | "billed";
export type MailState = "read" | "blocked" | "retry" | "cancelled" | "locked" | "sending" | "closing" | "nopreview" | "sent";

type Body =
  | { kind: "visit"; row: UpcomingRow; state: VisitState }
  | { kind: "mail"; number: string; code: string; amount: number; item: OutboxItem | null; visit?: UpcomingRow; state: MailState }
  | { kind: "draft"; invoice: ArItem; visit?: UpcomingRow; marked?: MarkAction }
  | { kind: "address"; note: VisitNote; time: string; onFile: boolean }
  | { kind: "unlinked"; row: UpcomingRow; state: "ask" | "retry" | "saving" }
  | { kind: "linked"; link: AppLink; invoiced: string; undoing: boolean }
  | { kind: "prospect"; code: string; price: number | null; calls: AppLink[]; saved: boolean }
  | { kind: "owed"; invoice: ArItem }
  | { kind: "paid"; invoice: ArItem }
  | { kind: "match"; match: Match; answer?: MatchChoice }
  | { kind: "deadline"; deadline: Deadline; kit?: Kit; toPayroll: boolean; canCheck: boolean; earlier: boolean; approvedRun: boolean }
  | { kind: "run"; run: PayrollRun; recorded?: ApprovalAction }
  | { kind: "leg"; leg: Leg; daysLate: number }
  | { kind: "kit"; kit: Kit; rows: Deadline[]; due: string; daysLeft: number | null }
  | { kind: "bank"; tx: Tx; rejected: string }
  | { kind: "blocker"; text: string }
  | { kind: "client"; row: OnboardingRow };

interface Place {
  id: string; part: Part; group: Group;
  screens: readonly WorkScreen[];
  late: boolean; // overdue: a payment past due, a deadline or a payroll payment past its date
}
export type Entry = Body & Place & { lane: Lane };
export type EntryOf<K extends Kind> = Extract<Entry, { kind: K }>;

/** A list that could not load. It is said in its place, never shown as empty. */
export interface Failure { id: string; lane: Lane; group: Group; screens: readonly WorkScreen[]; text: string }
export interface Work { entries: Entry[]; failures: Failure[] }

export interface WorkInput {
  today: string; // Pacific, YYYY-MM-DD
  now?: number;
  txs: Tx[]; latest: Map<string, Decision>; invoices: ArItem[];
  deadlines: Deadline[]; // as published
  payroll: PayrollRun | null; kits: Kit[]; closeBlockers: string[];
  upcoming: UpcomingRow[] | null; // null: could not load
  outbox: OutboxItem[] | null; // null: names off, still loading, or failed (outboxNote)
  outboxNote: string;
  matches: Match[] | null; matchesFailed: boolean;
  onboarding: OnboardingRow[] | null; onboardingFailed: boolean;
  // This session only, in memory:
  requested: ReadonlyMap<string, OutboxRequest>; askedAt: ReadonlyMap<string, number>; requestedVisits: ReadonlySet<string>;
  marked: ReadonlyMap<string, MarkAction>; matchAnswers: ReadonlyMap<string, MatchChoice>;
  links: readonly AppLink[]; // calendar events answered in the app (App Links)
  clients: readonly LinkClient[]; // App Links: who can be linked, and who is still a prospect
  noAddress: readonly NoAddress[]; // App Links: coming appointments with no address on the calendar
  answered: ReadonlyMap<string, "LINK" | "SKIP" | "PROSPECT" | "DROP" | "UNLINK">; // this session, by App Upcoming key
  filed: ReadonlySet<string>; approvalSent: { action: ApprovalAction; fingerprint: string } | null;
}

/** Billing that never emails: the draft is handed over, then marked. */
export const handOver = (r: UpcomingRow): boolean => r.billing === "at_visit" || r.billing === "none";
const visitDate = (r: UpcomingRow) => (r.start || r.invoiceDate).slice(0, 10);

// Items that belong to the quarterly payroll run (the run itself, the EFTPS deposit, the EDD deposit).
const PAYROLL_IDS = new Set(["I1", "F2", "C3"]);
export const deadlineKey = (d: { id: string; period: string }): string => d.id + "|" + d.period;

const SOON = 7, FAR = 90; // days
const ON_TODAY: readonly WorkScreen[] = ["today"];
const ON_INVOICES: readonly WorkScreen[] = ["today", "ar"];
const ON_PAYROLL: readonly WorkScreen[] = ["tx", "deadlines", "payroll"];

type Push = (b: Body, p: Omit<Place, "late"> & { late?: boolean }) => void;

function visitEntries(i: WorkInput, push: Push): void {
  const rows = i.upcoming ?? [];
  const list = todoList(rows, i.today);
  const inWindow = list.groups.flatMap((g) => g.rows);
  // Anything that can be billed or is drafted is never dropped, whatever its date.
  const shown = [...inWindow, ...rows.filter((r) => (r.state === "READY" || r.state === "DRAFTED") && !inWindow.includes(r))]
    .sort((a, b) => Number(isMonthly(a)) - Number(isMonthly(b)) || a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
  const known = new Set([...(i.outbox ?? []).map((o) => o.number), ...i.invoices.map((x) => x.number)]);
  shown.forEach((row, n) => {
    const id = "visit:" + (row.key || `${row.code}|${row.start}|${n}`);
    const isToday = !isMonthly(row) && visitDate(row) === i.today;
    switch (row.state) {
      case "READY": {
        const asked = !!row.key && i.requestedVisits.has(row.key);
        const failed = asked && notDone(i.askedAt.get(row.key), row.published, i.now);
        if (!canCreate(row)) push({ kind: "visit", row, state: "nokey" }, { id, part: "waiting", group: "visit", screens: ON_TODAY });
        else if (asked && !failed) push({ kind: "visit", row, state: "requested" }, { id, part: "waiting", group: "goout", screens: ON_TODAY });
        else push({ kind: "visit", row, state: failed ? "retry" : "create" }, { id, part: "needs", group: isToday && handOver(row) ? "visitToday" : "visits", screens: ON_TODAY });
        break;
      }
      case "UPCOMING": push({ kind: "visit", row, state: isMonthly(row) ? "month" : "coming" }, { id, part: "waiting", group: "visit", screens: ON_TODAY }); break;
      case "WAVE": push({ kind: "visit", row, state: "wave" }, { id, part: "waiting", group: "visit", screens: ON_TODAY }); break;
      case "DRAFTED":
        // Shown once, as its email or its draft; on its own only while neither has reached the app.
        if (!row.number || (!known.has(row.number) && row.email !== "N")) push({ kind: "visit", row, state: "drafted" }, { id, part: "waiting", group: "goout", screens: ON_TODAY });
        break;
      default: push({ kind: "visit", row, state: "billed" }, { id, part: "closed", group: "billed", screens: ON_TODAY });
    }
  });
  // Missing addresses: the visits' own notes, plus every coming appointment the script checked (weeks ahead, and
  // ones nobody has linked yet). One line per client and day; unlinked ones are told apart by their time.
  const gaps = new Map<string, Extract<Body, { kind: "address" }>>();
  for (const note of shown.flatMap((r) => r.visitNotes).filter(addressMissing)) gaps.set(`${note.date}|${note.code}`, { kind: "address", note, time: "", onFile: false });
  for (const x of i.noAddress) {
    const date = x.start.slice(0, 10), key = `${date}|${x.code || x.start}`;
    const note = gaps.get(key)?.note ?? { date, code: x.code, over: false, filed: false, docId: "", blank: null, address: false };
    gaps.set(key, { kind: "address", note, time: x.code ? "" : x.start, onFile: x.onFile });
  }
  for (const [key, body] of [...gaps].sort((a, b) => a[0].localeCompare(b[0]))) push(body, { id: "address:" + key, part: "needs", group: "outside", screens: ON_TODAY });
  for (const row of rows.filter((r) => r.state === "UNLINKED" && r.key && r.start).sort((a, b) => a.start.localeCompare(b.start))) {
    const said = i.answered.get(row.key), id = "unlinked:" + row.key;
    const failed = !!said && said !== "UNLINK" && notDone(i.askedAt.get(row.key), row.published, i.now);
    if (said && said !== "UNLINK" && !failed) push({ kind: "unlinked", row, state: "saving" }, { id, part: "waiting", group: "goout", screens: ON_TODAY });
    else push({ kind: "unlinked", row, state: failed ? "retry" : "ask" }, { id, part: "needs", group: "links", screens: ON_TODAY });
  }
  const prospects = new Set(i.clients.filter((c) => c.prospect).map((c) => c.code));
  for (const c of i.clients.filter((x) => x.prospect && i.answered.get(x.code) !== "DROP")) { // archived: gone at once
    const calls = i.links.filter((l) => l.kind === "PROSPECT" && l.code === c.code);
    const saved = calls.some((l) => i.answered.get(l.key) === "UNLINK");
    push({ kind: "prospect", code: c.code, price: c.price, calls, saved }, { id: "prospect:" + c.code, part: "waiting", group: "prospects", screens: ON_TODAY });
  }
  for (const link of i.links.filter((l) => !(l.kind === "PROSPECT" && prospects.has(l.code)))) {
    const month = (r: UpcomingRow) => (isMonthly(r) ? (r.invoiceDate || r.start).slice(0, 7) : visitDate(r));
    const billed = rows.find((r) => r.code === link.code && r.number && month(r) === link.start.slice(0, isMonthly(r) ? 7 : 10));
    push({ kind: "linked", link, invoiced: billed?.number ?? "", undoing: i.answered.get(link.key) === "UNLINK" }, { id: "linked:" + link.key, part: "closed", group: "linked", screens: ON_TODAY });
  }
}

function invoiceEntries(i: WorkInput, push: Push): void {
  const visitOf = (number: string) => (i.upcoming ?? []).find((r) => r.number === number);
  const add = (state: MailState, x: { number: string; code: string; amount: number; item: OutboxItem | null }, part: Part, group: Group) =>
    push({ kind: "mail", ...x, visit: visitOf(x.number), state }, { id: "invoice:" + x.number, part, group, screens: ON_INVOICES });
  const emailed = new Set<string>();
  for (const item of i.outbox ?? []) {
    if (emailed.has(item.number)) continue;
    emailed.add(item.number);
    const x = { number: item.number, code: item.code, amount: item.total, item };
    if (item.status === "SENT") {
      push({ kind: "mail", ...x, state: "sent" }, { id: "sent:" + item.number, part: "closed", group: "emails", screens: ON_INVOICES });
      continue;
    }
    const asked = i.requested.get(item.number);
    if (asked && asked !== "CANCEL" && notDone(i.askedAt.get(item.number), item.prepared, i.now)) add("retry", x, "needs", "mails");
    else if (asked === "SEND") add("sending", x, "waiting", "goout");
    else if (asked === "CLOSE_OUT") add("closing", x, "waiting", "goout");
    else if (asked === "CANCEL") add("cancelled", x, "needs", "mails");
    else add(canApprove(item) ? "read" : "blocked", x, "needs", "mails");
  }
  for (const invoice of i.invoices) {
    if (invoice.status !== "DRAFT" || emailed.has(invoice.number)) continue; // an email in the outbox stands for its draft
    const x = { number: invoice.number, code: invoice.code, amount: invoice.amount, item: null };
    const at = { id: "invoice:" + invoice.number, screens: ON_INVOICES };
    const asked = i.requested.get(invoice.number), marked = i.marked.get(invoice.number);
    if (marked) push({ kind: "draft", invoice, marked }, { ...at, part: "waiting", group: "goout" });
    else if (invoice.emailDraft === false) push({ kind: "draft", invoice, visit: visitOf(invoice.number) }, { ...at, part: "needs", group: "drafts" });
    else if (asked === "SEND") add("sending", x, "waiting", "goout");
    else if (asked === "CLOSE_OUT") add("closing", x, "waiting", "goout");
    else if (i.outbox === null) add("locked", x, "needs", "mails");
    else add("nopreview", x, "waiting", "goout");
  }
  const inAppInvoices = new Set(i.invoices.map((x) => x.number));
  const seenNoEmail = new Set<string>();
  for (const row of i.upcoming ?? []) {
    if (row.state !== "DRAFTED" || row.email !== "N" || !row.number || inAppInvoices.has(row.number) || seenNoEmail.has(row.number)) continue;
    seenNoEmail.add(row.number);
    const invoice: ArItem = {
      number: row.number, code: row.code, invoiceDate: row.invoiceDate, due: "",
      amount: row.amount ?? 0, status: "DRAFT", source: "ncpt-books", ageDays: daysBetween(row.invoiceDate, i.today),
      paidOn: "", deposit: "", emailDraft: false,
    };
    const at = { id: "invoice:" + invoice.number, screens: ON_INVOICES };
    const marked = i.marked.get(invoice.number);
    if (marked) push({ kind: "draft", invoice, visit: row, marked }, { ...at, part: "waiting", group: "goout" });
    else push({ kind: "draft", invoice, visit: row }, { ...at, part: "needs", group: "drafts" });
  }
  // Late first (the longest overdue at the top), then by due date; no due date last.
  const owed = i.invoices.filter(isOpen).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.number.localeCompare(b.number));
  for (const invoice of owed) push({ kind: "owed", invoice }, { id: "invoice:" + invoice.number, part: "waiting", group: "payment", screens: ON_INVOICES, late: !!invoice.due && invoice.due < i.today });
  for (const invoice of invoiceStats(i.invoices, i.today).paid30) push({ kind: "paid", invoice }, { id: "invoice:" + invoice.number, part: "closed", group: "paid", screens: ON_INVOICES });
}

const byDue = (a: Deadline, b: Deadline) => (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title);

function dueEntries(i: WorkInput, push: Push): void {
  const run = i.payroll && i.payroll.amounts.length > 0 ? i.payroll : null;
  let runCounted = false; // the run stands for its own deadline (I1) while it needs someone or was just answered here
  if (run) {
    const fresh = i.approvalSent && i.approvalSent.fingerprint === run.fingerprint ? i.approvalSent.action : undefined;
    const id = "run:" + run.ref;
    if (run.approval === "approved" && fresh !== "REVOKE") push({ kind: "run", run }, { id, part: "closed", group: "approval", screens: ["payroll"] });
    else {
      runCounted = true;
      const answered = run.approval === "approved" || fresh === "APPROVE";
      if (answered) push({ kind: "run", run, recorded: fresh }, { id, part: "waiting", group: "hourly", screens: ON_PAYROLL });
      else push({ kind: "run", run, recorded: run.approval === "stale" ? fresh : undefined }, { id, part: "needs", group: "run", screens: ON_PAYROLL, late: !!run.runBy && run.runBy < i.today });
    }
    for (const leg of run.legs) {
      const daysLate = leg.clearBy ? daysBetween(leg.clearBy, i.today) ?? 0 : 0;
      const b: Body = { kind: "leg", leg, daysLate }, id = "leg:" + leg.key;
      if (leg.status === "matched") push(b, { id, part: "closed", group: "cleared", screens: ["payroll"] });
      else if (leg.status === "mismatch" || (leg.status === "pending" && daysLate > 0)) push(b, { id, part: "needs", group: "legs", screens: ON_PAYROLL, late: daysLate > 0 });
      else push(b, { id, part: "waiting", group: "forbank", screens: ["payroll"] });
    }
  }

  const needy = new Set<string>(); // deadlines already in Needs, so their kit is not counted a second time on Today
  const used = new Set<string>();
  for (const d of [...i.deadlines].sort(byDue)) {
    const key = deadlineKey(d);
    let id = "deadline:" + key;
    while (used.has(id)) id += "+";
    used.add(id);
    const kit = kitForDeadline(i.kits, d.id, d.period);
    const toPayroll = !kit && PAYROLL_IDS.has(d.id) && !!i.payroll && i.payroll.ref === d.period;
    const here = i.filed.has(key), done = here || d.state === "done", left = d.daysLeft;
    const isRun = !!run && d.id === "I1" && d.period === run.ref && !done && d.state !== "exempt";
    if (isRun && runCounted) continue; // counted once, as the run
    const b: Body = {
      kind: "deadline", deadline: here ? { ...d, state: "done" } : d, kit, toPayroll, approvedRun: isRun,
      canCheck: !done && canCheckOff(d, !!kit) && !toPayroll, earlier: done && !here && left !== null && left < 0,
    };
    const put = (part: Part, group: Group, late = false) =>
      push(b, { id, part, group, late, screens: part === "needs" ? ["tx", "deadlines"] : ["deadlines"] });
    if (done) push(b, { id, part: "closed", group: "done", screens: here ? ["today", "deadlines"] : ["deadlines"] });
    else if (d.state === "exempt") push(b, { id, part: "closed", group: "exempt", screens: ["deadlines"] });
    else if (isRun) put("waiting", "forbank"); // approved: what is left is its payments, which have entries of their own
    else if (d.state === "undated" || left === null) put("waiting", d.state === "blocked" ? "first" : "nodate");
    else if (left < 0) { needy.add(key); put("needs", "deadlines", true); }
    else if (d.state === "blocked") put("waiting", "first");
    else if (left <= SOON) { needy.add(key); put("needs", "deadlines"); }
    else put("waiting", left <= FAR ? "date" : "later");
  }

  const kits = i.kits.filter((k) => k.id !== "TIES").map((kit) => { // the year-end tie-outs are a reference table, not a filing
    const rows = deadlinesForKit(kit, i.deadlines);
    return { kit, rows, open: rows.filter((r) => r.state !== "done" && !i.filed.has(deadlineKey(r))).sort(byDue) };
  }).sort((a, b) => (a.open[0]?.due || "9999").localeCompare(b.open[0]?.due || "9999") || a.kit.title.localeCompare(b.kit.title));
  for (const { kit, rows, open } of kits) {
    const first = open.find((r) => r.due), daysLeft = first?.daysLeft ?? null, blocked = kit.status === "blocked";
    const b: Body = { kind: "kit", kit, rows, due: first?.due ?? "", daysLeft };
    const id = "kit:" + deadlineKey(kit), late = daysLeft !== null && daysLeft < 0;
    if (rows.length ? open.length === 0 : i.filed.has(deadlineKey(kit))) push(b, { id, part: "closed", group: "filed", screens: ["kits"] });
    else if (failingTies(kit).length > 0 || late || (daysLeft !== null && daysLeft <= SOON && !blocked)) {
      push(b, { id, part: "needs", group: "kits", late, screens: open.some((r) => needy.has(deadlineKey(r))) ? ["kits"] : ["tx", "kits"] });
    } else push(b, { id, part: "waiting", group: blocked ? "first" : daysLeft === null ? "nodate" : "date", screens: ["kits"] });
  }
}

function booksEntries(i: WorkInput, push: Push): void {
  const rank = { high: 0, medium: 1, low: 2 } as const;
  for (const match of proposedMatches(i.matches ?? []).sort((a, b) => rank[a.confidence] - rank[b.confidence])) {
    const answer = matchAnswer(match.id, i.matchAnswers, i.latest);
    push({ kind: "match", match, answer }, { id: "match:" + match.id, part: answer ? "waiting" : "needs", group: answer ? "hourly" : "deposits", screens: ["tx"] });
  }
  i.txs.forEach((tx, n) => {
    const b: Body = { kind: "bank", tx, rejected: rejection(tx, i.latest) }, id = `bank:${tx.entry}#${n}`;
    if (needsBooking(tx, i.latest)) push(b, { id, part: "needs", group: "bank", screens: ["tx"] });
    else if (isPending(tx, i.latest)) push(b, { id, part: "waiting", group: "hourly", screens: ["tx"] });
    else push(b, { id, part: "closed", group: "lines", screens: ["tx"] });
  });
  i.closeBlockers.forEach((text, n) => push({ kind: "blocker", text }, { id: "blocker:" + n, part: "needs", group: "outside", screens: ["tx"] }));
  for (const row of i.onboarding ?? []) push({ kind: "client", row }, { id: "client:" + row.code, part: "needs", group: "outside", screens: ["tx"] });
}

// Position in a list. In Needs a late payroll run and late payments come first, then late deadlines, then what is due soon.
const ORDER: Record<Group, number> = {
  visitToday: 0, mails: 1, visits: 2, drafts: 3, links: 4, legs: 11, run: 13, deadlines: 14, kits: 15, deposits: 16, bank: 17, outside: 18,
  payment: 0, goout: 1, prospects: 1.5, visit: 2, first: 3, date: 4, forbank: 5, hourly: 6, nodate: 7, later: 8,
  paid: 0, emails: 1, billed: 2, linked: 2.5, lines: 3, approval: 4, cleared: 5, filed: 6, done: 7, exempt: 8,
};
const place = (e: Entry): number => (e.part === "needs" && e.late && e.group === "run" ? 10 : e.part === "needs" && e.late && e.group === "deadlines" ? 12 : ORDER[e.group]);

export function buildWork(i: WorkInput): Work {
  const entries: Entry[] = [];
  const push: Push = (b, p) => { entries.push({ ...b, late: false, ...p, lane: OWNER[b.kind] }); };
  visitEntries(i, push);
  invoiceEntries(i, push);
  dueEntries(i, push);
  booksEntries(i, push);
  entries.sort((a, b) => place(a) - place(b)); // stable: each builder already sorted inside its groups
  const failures: Failure[] = [];
  if (i.upcoming === null) failures.push({ id: "visits", lane: "Julie", group: "visits", screens: ON_TODAY, text: "Visits could not load. Tap Refresh." });
  if (i.outboxNote) failures.push({ id: "mails", lane: "Julie", group: "mails", screens: ON_INVOICES, text: i.outboxNote });
  if (i.matchesFailed) failures.push({ id: "deposits", lane: "Wade", group: "deposits", screens: ["tx"], text: "Deposits could not load. Tap Refresh." });
  if (i.onboardingFailed) failures.push({ id: "clients", lane: "Wade", group: "outside", screens: ["tx"], text: "Clients to set up could not load. Tap Refresh." });
  return { entries, failures };
}

export interface View {
  who: Lane; needs: Entry[]; waiting: Entry[]; closed: Entry[];
  late: number; // waiting items past due ("2 late")
  overdue: boolean; // something in Needs is past its date
  failures: Failure[];
  empty: boolean; // nothing of theirs on this screen, and nothing failed to load
}

/** One person's lists on one screen. Every count in the app is a length from here. */
export function view(w: Work, who: Lane, screen: WorkScreen): View {
  const mine = w.entries.filter((e) => e.lane === who && e.screens.includes(screen));
  const part = (p: Part) => mine.filter((e) => e.part === p);
  const needs = part("needs"), waiting = part("waiting"), failures = w.failures.filter((f) => f.lane === who && f.screens.includes(screen));
  return {
    who, needs, waiting, closed: part("closed"), failures,
    late: waiting.filter((e) => e.late).length, overdue: needs.some((e) => e.late), empty: mine.length === 0 && failures.length === 0,
  };
}

export interface Badge { count: number; late: boolean }
/** The number beside a screen in the bar, the rail and the Menu: that person's own Needs you there. Lacquer only on Due and Payroll run. */
export function badge(w: Work, who: Lane, screen: string): Badge {
  if (!(WORK_SCREENS as readonly string[]).includes(screen)) return { count: 0, late: false };
  const v = view(w, who, screen as WorkScreen);
  return { count: v.needs.length, late: (screen === "deadlines" || screen === "payroll" || screen === "tx") && v.overdue };
}

/** Books/Wade "needs" items that are late or due within 7 days, for the small Books section at the bottom of Today.
 *  Deposits without a due date never show on Today. */
export function booksSoon(w: Work, today: string): Entry[] {
  return w.entries.filter((e) => {
    if (e.lane !== "Wade" || e.part !== "needs") return false;
    if (e.kind === "deadline") return e.late || (e.deadline.daysLeft !== null && e.deadline.daysLeft <= SOON);
    if (e.kind === "kit") return e.late || (e.daysLeft !== null && e.daysLeft <= SOON);
    if (e.kind === "run") {
      if (e.late) return true;
      if (!e.run.runBy) return false;
      const d = daysBetween(today, e.run.runBy);
      return d !== null && d <= SOON;
    }
    if (e.kind === "leg") {
      if (e.late) return true;
      if (!e.leg.clearBy) return false;
      const d = daysBetween(today, e.leg.clearBy);
      return d !== null && d <= SOON;
    }
    return false;
  });
}

/** Has an action of its own: never one that records something done elsewhere, never a doubtful deposit, never a bank line. */
export function canLead(e: Entry): boolean {
  switch (e.kind) {
    case "visit": case "unlinked": case "run": case "leg": case "kit": return true;
    case "mail": return !!e.item;
    case "match": return e.match.confidence === "high";
    case "deadline": return !!e.kit || e.toPayroll;
    default: return false;
  }
}
/** The one large item with the one solid button, or none. */
export const leadOf = (v: View): Entry | undefined => v.needs.find(canLead);

export interface AgendaLine { time: string; codes: string[] }
/** Today's visits, partners included, in time order. A visit inside a monthly row has no time of its own and goes last. */
export function agenda(rows: UpcomingRow[], today: string): AgendaLine[] {
  const seen = new Set<string>();
  const out: AgendaLine[] = [];
  const day = rows.filter((r) => r.state !== "UNLINKED" && !isMonthly(r) && visitDate(r) === today).sort((a, b) => a.start.localeCompare(b.start));
  for (const r of day) {
    const codes = [...new Set([r.code, ...r.visitNotes.filter((v) => v.date === today).map((v) => v.code)])];
    codes.forEach((c) => seen.add(c));
    out.push({ time: r.start, codes });
  }
  for (const v of rows.flatMap((r) => r.visitNotes)) {
    if (v.date !== today || seen.has(v.code)) continue;
    seen.add(v.code);
    out.push({ time: "", codes: [v.code] });
  }
  return out;
}

export interface FenceLine { key: string; text: string; screen: WorkScreen | ""; entries: Entry[]; failure: string }
/** Today, the other person's work: one line per kind and a count. A line with no screen of its own opens in place. */
export function fenceLines(v: View): FenceLine[] {
  const line = (key: string, text: string, screen: WorkScreen | "", part: Entry[], ...groups: Group[]): FenceLine => {
    const entries = groups.length ? part.filter((e) => groups.includes(e.group)) : part;
    const late = entries.filter((e) => e.late).length;
    const word = !late || key === "deadlines" ? "" : key === "payment" ? `, ${late} late` : ", late";
    return { key, text: text + word, screen, entries, failure: part === v.needs ? v.failures.filter((f) => groups.includes(f.group)).map((f) => f.text).join(" ") : "" };
  };
  const lines = v.who === "Julie" ? [
    line("visits", "Visits to invoice", "ar", v.needs, "visitToday", "visits"), line("mails", "Invoice emails to approve", "ar", v.needs, "mails"),
    line("drafts", "Drafts with no email", "ar", v.needs, "drafts"), line("links", "Calendar visits to link", "ar", v.needs, "links"), line("outside", "Calendar fixes", "ar", v.needs, "outside"),
    line("payment", "Waiting for payment", "ar", v.waiting, "payment"), line("goout", "Invoices going out", "ar", v.waiting, "goout"), line("prospects", "Prospects", "ar", v.waiting, "prospects"),
    line("visit", "Visits coming up", "ar", v.waiting, "visit"), line("closed", "Sent, paid or invoiced", "ar", v.closed),
  ] : [
    line("run", "Payroll run and payments", "payroll", v.needs, "run", "legs"), line("deadlines", "Deadlines late or due this week", "deadlines", v.needs, "deadlines"),
    line("kits", "Filing kits to check", "kits", v.needs, "kits"), line("deposits", "Deposits to OK", "ar", v.needs, "deposits"),
    line("bank", "Bank lines to book", "tx", v.needs, "bank"), line("outside", "Fixes outside the app", "", v.needs, "outside"),
    line("waiting", "Waiting on a date or an update", "deadlines", v.waiting), line("closed", "Finished lately", "tx", v.closed),
  ];
  return lines.filter((l) => l.entries.length > 0 || l.failure);
}
