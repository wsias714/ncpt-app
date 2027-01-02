import { describe, expect, it } from "vitest";
import { demoDeadlines, demoMatchesFor, demoOnboardingFor, demoOutboxFor, demoTabsFor, demoUpcomingFor } from "./demo.ts";
import { parseDeadlines, type Deadline, type DeadlineState } from "./deadlines.ts";
import { buildModel } from "./model.ts";
import { parseOnboarding } from "./onboarding.ts";
import { parseOutbox, type OutboxItem } from "./outbox.ts";
import { parseMatches, type ArItem, type Match, type Tx } from "./parse.ts";
import type { Leg, PayrollRun } from "./payroll.ts";
import { parseUpcoming, UP_STATES, type UpcomingRow } from "./upcoming.ts";
import type { Who } from "./who.ts";
import { agenda, badge, booksSoon, buildWork, canLead, fenceLines, leadOf, otherLane, OWNER, view, WORK_SCREENS, type Entry, type Work, type WorkInput } from "./work.ts";

const TODAY = "2030-03-15", NOW = Date.parse("2030-03-15T20:00:00Z");
const PEOPLE: Who[] = ["Julie", "Wade"];
const EMPTY: WorkInput = {
  today: TODAY, now: NOW, txs: [], latest: new Map(), invoices: [], deadlines: [], payroll: null, kits: [], closeBlockers: [],
  upcoming: [], links: [], clients: [], noAddress: [], answered: new Map(), outbox: [], outboxNote: "", matches: [], matchesFailed: false, onboarding: [], onboardingFailed: false,
  requested: new Map(), askedAt: new Map(), requestedVisits: new Set(), marked: new Map(), matchAnswers: new Map(), filed: new Set(), approvalSent: null,
};
const build = (p: Partial<WorkInput>): Work => buildWork({ ...EMPTY, ...p });
/** The single entry a single thing becomes: its place, and nothing else. */
const only = (p: Partial<WorkInput>): Entry => { const w = build(p); expect(w.entries).toHaveLength(1); return w.entries[0]!; };
const at = (e: Entry) => [e.lane, e.part, e.group];

function demoInput(search = "", over: Partial<WorkInput> = {}): WorkInput {
  const m = buildModel(demoTabsFor(search, TODAY), TODAY);
  return { ...EMPTY, txs: m.txs, latest: m.latest, invoices: m.invoices, deadlines: m.deadlines, payroll: m.payroll, kits: m.kits, closeBlockers: m.summary.closeBlockers,
    upcoming: parseUpcoming(demoUpcomingFor(search, TODAY)), outbox: parseOutbox(demoOutboxFor(search, TODAY)), matches: parseMatches(demoMatchesFor(search, TODAY)),
    onboarding: parseOnboarding(demoOnboardingFor(search)), ...over };
}

const visit = (p: Partial<UpcomingRow>): UpcomingRow => ({
  key: "V-1", code: "Customer A", billing: "per_visit", start: `${TODAY}T09:00-08:00`, end: `${TODAY}T10:00-08:00`, hours: 1, visits: 1, amount: 200, invoiceDate: TODAY,
  readyAt: "", state: "READY", number: "", note: "", fingerprint: "fp", published: "2030-03-15T19:59:00Z", visitNotes: [], ...p });
const mail = (p: Partial<OutboxItem> = {}): OutboxItem => ({
  number: "9101", code: "Customer A", date: TODAY, due: "2030-04-14", total: 200, to: "a@example.com", cc: "", subject: "s", body: "b", attachment: "x.pdf", pdf: "", lines: "",
  status: "READY", fingerprint: "fp", prepared: "2030-03-15T19:59:00Z", ...p });
const inv = (p: Partial<ArItem>): ArItem => ({ number: "9101", code: "Customer A", invoiceDate: "2030-03-01", due: "2030-03-31", amount: 200, status: "SENT", source: "", ageDays: 14, paidOn: "", deposit: "", emailDraft: null, ...p });
const dl = (state: DeadlineState, left: number | null, p: Partial<Deadline> = {}): Deadline => ({
  id: "X1", title: "Thing", domain: "", kind: "license", period: "2030", due: left === null ? "" : new Date(Date.parse(TODAY) + left * 86_400_000).toISOString().slice(0, 10), rawDue: "", rolled: false,
  daysLeft: left, state, blocker: "", method: "", level: "", verify: "", bench: "", note: "", ...p });
const tx = (p: Partial<Tx>): Tx => ({ entry: "bank:1", date: TODAY, account: "Checking", amount: -5, description: "X", code: "", category: "", status: "review", source: "", locked: false, appliedTo: "", ...p });
const match = (p: Partial<Match> = {}): Match => ({ id: "m1", date: TODAY, amount: 200, rail: "zelle", confidence: "high", code: "Customer A", invoices: ["9104"], invoiceTotal: 200, variance: "", status: "proposed", why: "", alternatives: [], ...p });
const run = (p: Partial<PayrollRun> = {}): PayrollRun => ({ ref: "2030Q1", fingerprint: "f", amountsJson: "{}", amounts: [{ key: "gross", label: "Gross", amount: 1 }], checks: [], legs: [], filing: [], approval: "none", approvalDetail: "", canApprove: true, canApproveDetail: "", trackerOk: true, trackerWhy: "", runBy: "2030-03-20", built: "", meta: [], ...p });
const leg = (p: Partial<Leg>): Leg => ({ key: "eftps", label: "EFTPS", expected: 10, clearBy: "2030-03-20", status: "pending", portal: "", clearedOn: "", clearedAmount: null, diff: null, personalOn: "", ...p });

describe("visits land in one part, Julie's", () => {
  const long = NOW - 600_000;
  it.each<[string, Partial<WorkInput>, string, string]>([
    ["ready", { upcoming: [visit({})] }, "needs", "visits"],
    ["ready today, billed at the visit", { upcoming: [visit({ billing: "at_visit" })] }, "needs", "visitToday"],
    ["ready from long ago", { upcoming: [visit({ start: "2029-12-01T09:00-08:00" })] }, "needs", "visits"],
    ["ready with no key", { upcoming: [visit({ key: "", fingerprint: "" })] }, "waiting", "visit"],
    ["requested here", { upcoming: [visit({})], requestedVisits: new Set(["V-1"]), askedAt: new Map([["V-1", NOW]]) }, "waiting", "goout"],
    ["requested, and not done", { upcoming: [visit({})], requestedVisits: new Set(["V-1"]), askedAt: new Map([["V-1", long]]) }, "needs", "visits"],
    ["coming", { upcoming: [visit({ state: "UPCOMING" })] }, "waiting", "visit"],
    ["monthly, running", { upcoming: [visit({ state: "UPCOMING", billing: "monthly" })] }, "waiting", "visit"],
    ["Wave", { upcoming: [visit({ state: "WAVE" })] }, "waiting", "visit"],
    ["drafted, nothing else known yet", { upcoming: [visit({ state: "DRAFTED", number: "9101" })] }, "waiting", "goout"],
    ["sent", { upcoming: [visit({ state: "SENT", number: "9101" })] }, "closed", "billed"],
    ["issued", { upcoming: [visit({ state: "ISSUED", number: "9101" })] }, "closed", "billed"],
    ["paid", { upcoming: [visit({ state: "PAID", number: "9101" })] }, "closed", "billed"],
    ["an unlinked event", { upcoming: [visit({ state: "UNLINKED", code: "" })] }, "needs", "links"],
    ["an unlinked event just answered", { upcoming: [visit({ state: "UNLINKED", code: "" })], answered: new Map([["V-1", "LINK" as const]]), askedAt: new Map([["V-1", NOW]]) }, "waiting", "goout"],
    ["a prospect", { clients: [{ code: "Customer P", price: 200, prospect: true }], links: [{ key: "U-9", code: "Customer P", kind: "PROSPECT" as const, start: "2030-03-05T09:00-08:00", end: "2030-03-05T10:00-08:00" }] }, "waiting", "prospects"],
    ["a prospect call by someone now a client", { clients: [{ code: "Customer P", price: 200, prospect: false }], links: [{ key: "U-9", code: "Customer P", kind: "PROSPECT" as const, start: "2030-03-05T09:00-08:00", end: "2030-03-05T10:00-08:00" }] }, "closed", "linked"],
    ["an appointment weeks ahead with no address", { noAddress: [{ code: "Customer A", start: "2030-04-20T09:00-07:00", onFile: true }] }, "needs", "outside"],
    ["a link in force", { links: [{ key: "U-1", code: "Customer A", kind: "LINK" as const, start: "2030-03-05T09:00-08:00", end: "2030-03-05T10:00-08:00" }] }, "closed", "linked"],
  ])("%s", (_n, p, part, group) => expect(at(only(p))).toEqual(["Julie", part, group]));

  it("a drafted visit is shown once, as its email or its draft", () => {
    const upcoming = [visit({ state: "DRAFTED", number: "9101" })];
    expect(at(only({ upcoming, outbox: [mail()] }))).toEqual(["Julie", "needs", "mails"]);
    expect(at(only({ upcoming, invoices: [inv({ status: "DRAFT", emailDraft: false })] }))).toEqual(["Julie", "needs", "drafts"]);
  });
  it("a coming visit with no address waits, and adds one fix", () => {
    const note = { date: "2030-03-16", code: "Customer A", over: false, filed: false, docId: "", blank: null, address: false };
    const w = build({ upcoming: [visit({ state: "UPCOMING", start: "2030-03-16T09:00-08:00", visitNotes: [note, note] })] });
    expect(w.entries.map((e) => [e.kind, e.part])).toEqual([["visit", "waiting"], ["address", "needs"]]);
  });
  it("today's own coming visits are in the agenda and in Today Waiting", () => {
    const upcoming = [visit({ state: "UPCOMING" })];
    expect(view(build({ upcoming }), "Julie", "today").waiting).toHaveLength(1);
    expect(agenda(upcoming, TODAY)).toEqual([{ time: `${TODAY}T09:00-08:00`, codes: ["Customer A"] }]);
  });
});

describe("emails, drafts and payments land in one part, Julie's", () => {
  const ask = (a: "SEND" | "CANCEL" | "CLOSE_OUT", when = NOW) => ({ requested: new Map([["9101", a]]), askedAt: new Map([["9101", when]]) });
  const draft = (emailDraft: boolean | null) => [inv({ status: "DRAFT", emailDraft })];
  it.each<[string, Partial<WorkInput>, string, string, string]>([
    ["to approve", { outbox: [mail()] }, "needs", "mails", "read"],
    ["no recipient", { outbox: [mail({ to: "" })] }, "needs", "mails", "blocked"],
    ["no PDF", { outbox: [mail({ attachment: "" })] }, "needs", "mails", "blocked"],
    ["approved here", { outbox: [mail()], ...ask("SEND") }, "waiting", "goout", "sending"],
    ["closed out here", { outbox: [mail()], ...ask("CLOSE_OUT") }, "waiting", "goout", "closing"],
    ["cancelled", { outbox: [mail()], ...ask("CANCEL") }, "needs", "mails", "cancelled"],
    ["not done", { outbox: [mail()], ...ask("SEND", NOW - 600_000) }, "needs", "mails", "retry"],
    ["sent", { outbox: [mail({ status: "SENT" })] }, "closed", "emails", "sent"],
    ["draft, names off", { outbox: null, invoices: draft(true) }, "needs", "mails", "locked"],
    ["draft, older grid, names off", { outbox: null, invoices: draft(null) }, "needs", "mails", "locked"],
    ["draft with no preview yet", { invoices: draft(true) }, "waiting", "goout", "nopreview"],
    ["approved here, then names turned off", { outbox: null, invoices: draft(true), ...ask("SEND") }, "waiting", "goout", "sending"],
  ])("%s", (_n, p, part, group, state) => { const e = only(p); expect(at(e)).toEqual(["Julie", part, group]); expect(e.kind === "mail" && e.state).toBe(state); });
  it("a draft with no email, marked or not", () => {
    expect(at(only({ invoices: draft(false) }))).toEqual(["Julie", "needs", "drafts"]);
    expect(at(only({ invoices: draft(false), marked: new Map([["9101", "MARK_ISSUED"]]) }))).toEqual(["Julie", "waiting", "goout"]);
  });
  it("an email in the outbox stands for its draft: one entry, not two", () => {
    for (const d of [true, false, null]) expect(only({ outbox: [mail()], invoices: draft(d) }).kind).toBe("mail");
  });
  it("owed waits, late ones first and counted; paid closes; void and written off are not shown", () => {
    const w = build({ invoices: [inv({ number: "1", due: "2030-03-31" }), inv({ number: "2", due: "2030-03-10" }), inv({ number: "3", status: "ISSUED", due: "2030-02-01" }), inv({ number: "4", due: TODAY }), inv({ number: "5", status: "VOID" }), inv({ number: "6", status: "WRITTEN_OFF" })] });
    expect(w.entries.map((e) => e.kind === "owed" && e.invoice.number)).toEqual(["3", "2", "4", "1"]);
    const v = view(w, "Julie", "ar");
    expect([v.needs.length, v.waiting.length, v.late]).toEqual([0, 4, 2]);
    expect(at(only({ invoices: [inv({ status: "PAID", paidOn: "2030-03-10" })] }))).toEqual(["Julie", "closed", "paid"]);
    expect(build({ invoices: [inv({ status: "PAID", paidOn: "2029-03-10" })] }).entries).toEqual([]);
  });
});

describe("Wade's work lands in one part, his", () => {
  it.each<[DeadlineState, number | null, string, string, boolean]>([
    ["open", -3, "needs", "deadlines", true], ["verify", -3, "needs", "deadlines", true], ["blocked", -3, "needs", "deadlines", true],
    ["open", 0, "needs", "deadlines", false], ["verify", 7, "needs", "deadlines", false], ["blocked", 0, "waiting", "first", false], ["blocked", 40, "waiting", "first", false],
    ["blocked", null, "waiting", "first", false], ["open", 8, "waiting", "date", false], ["verify", 90, "waiting", "date", false], ["open", 91, "waiting", "later", false], ["verify", 200, "waiting", "later", false],
    ["undated", null, "waiting", "nodate", false], ["verify", null, "waiting", "nodate", false], ["done", 3, "closed", "done", false], ["done", -30, "closed", "done", false], ["exempt", 3, "closed", "exempt", false], ["exempt", null, "closed", "exempt", false],
  ])("deadline %s, %s days", (state, left, part, group, late) => { const e = only({ deadlines: [dl(state, left)] }); expect(at(e)).toEqual(["Wade", part, group]); expect(e.late).toBe(late); });
  it("a deadline recorded here closes at once", () => expect(at(only({ deadlines: [dl("open", -3)], filed: new Set(["X1|2030"]) }))).toEqual(["Wade", "closed", "done"]));

  it("the payroll run, in every state", () => {
    const sent = (action: "APPROVE" | "REVOKE") => ({ action, fingerprint: "f" });
    for (const approval of ["none", "stale", "revoked"] as const) {
      expect(at(only({ payroll: run({ approval }) }))).toEqual(["Wade", "needs", "run"]);
      expect(at(only({ payroll: run({ approval }), approvalSent: sent("APPROVE") }))).toEqual(["Wade", "waiting", "hourly"]);
    }
    expect(at(only({ payroll: run({ approval: "approved" }) }))).toEqual(["Wade", "closed", "approval"]);
    expect(at(only({ payroll: run({ approval: "approved" }), approvalSent: sent("REVOKE") }))).toEqual(["Wade", "waiting", "hourly"]);
    expect(at(only({ payroll: run(), approvalSent: { action: "APPROVE", fingerprint: "other" } }))).toEqual(["Wade", "needs", "run"]); // another run's approval
  });
  it("the run's own deadline counts once", () => {
    const own = dl("open", -1, { id: "I1", period: "2030Q1" });
    expect(build({ payroll: run(), deadlines: [own] }).entries.map((e) => e.kind)).toEqual(["run"]);
    const approved = build({ payroll: run({ approval: "approved" }), deadlines: [own] });
    expect(view(approved, "Wade", "deadlines").needs).toEqual([]);
    expect(approved.entries.map((e) => [e.kind, e.part]).sort()).toEqual([["deadline", "waiting"], ["run", "closed"]]);
    expect(only({ payroll: null, deadlines: [own] }).kind).toBe("deadline"); // nothing published to stand for it
  });
  it.each<[string, Partial<Leg>, string, string]>([
    ["pending in time", {}, "waiting", "forbank"], ["pending late", { clearBy: "2030-03-01" }, "needs", "legs"], ["mismatch", { status: "mismatch" }, "needs", "legs"],
    ["matched", { status: "matched", clearBy: "2030-03-01" }, "closed", "cleared"], ["n/a", { status: "n/a", clearBy: "2030-03-01" }, "waiting", "forbank"], ["no date", { clearBy: "" }, "waiting", "forbank"],
  ])("a payment %s", (_n, p, part, group) => {
    const legs = build({ payroll: run({ legs: [leg(p)] }) }).entries.filter((e) => e.kind === "leg");
    expect(legs.map(at)).toEqual([["Wade", part, group]]);
  });

  it("bank lines: to book, saved here, refused, booked, ignored", () => {
    const d = (account: string, status = "") => new Map([["bank:1", { entry: "bank:1", account, note: "", who: "Wade", when: "", status }]]);
    expect(at(only({ txs: [tx({})] }))).toEqual(["Wade", "needs", "bank"]);
    expect(at(only({ txs: [tx({})], latest: d("6200") }))).toEqual(["Wade", "waiting", "hourly"]); // the count drops when it is booked here
    const no = only({ txs: [tx({})], latest: d("6200", "rejected: locked period") });
    expect([...at(no), no.kind === "bank" && no.rejected]).toEqual(["Wade", "needs", "bank", "locked period"]);
    expect(at(only({ txs: [tx({ status: "booked", code: "6200", locked: true })] }))).toEqual(["Wade", "closed", "lines"]);
    expect(at(only({ txs: [tx({ status: "ignored", code: "IGNORE" })] }))).toEqual(["Wade", "closed", "lines"]);
  });
  it("deposits, blockers and new clients", () => {
    for (const confidence of ["high", "medium", "low"] as const) expect(at(only({ matches: [match({ confidence })] }))).toEqual(["Wade", "needs", "deposits"]);
    expect(at(only({ matches: [match()], matchAnswers: new Map([["m1", "REJECT"]]) }))).toEqual(["Wade", "waiting", "hourly"]);
    expect(build({ matches: [match({ status: "validated" })] }).entries).toEqual([]); // shown through its paid invoice
    expect(at(only({ closeBlockers: ["2030-02: x"] }))).toEqual(["Wade", "needs", "outside"]);
    expect(at(only({ onboarding: [{ code: "Customer M", status: "New", needs: ["x"] }] }))).toEqual(["Wade", "needs", "outside"]);
  });
  it("filing kits: failing, late or due soon need him, the rest wait, filed closes", () => {
    const kit = { id: "F1", period: "2030", title: "Form", portal: "", fingerprint: "", status: "ready" as const, fields: [], ties: [], verify: [], blocked: [] };
    const kits = (left: number, k: object = {}, state: DeadlineState = "open") => build({ kits: [{ ...kit, ...k }], deadlines: [dl(state, left, { id: "F1" })] });
    const place = (w: Work) => { const e = w.entries.find((x) => x.kind === "kit")!; return [e.part, e.group]; };
    expect(place(kits(-1))).toEqual(["needs", "kits"]);
    expect(place(kits(7))).toEqual(["needs", "kits"]);
    expect(place(kits(30))).toEqual(["waiting", "date"]);
    expect(place(kits(30, { status: "blocked" }))).toEqual(["waiting", "first"]);
    expect(place(kits(30, { ties: [{ name: "a", label: "", value: "", note: "", status: "FAIL" }] }))).toEqual(["needs", "kits"]);
    expect(place(kits(30, {}, "done"))).toEqual(["closed", "filed"]);
    expect(view(kits(3), "Wade", "tx").needs.map((e) => e.kind)).toEqual(["deadline"]); // one filing, counted once on Books
  });
});

describe("the two people never share a list, a count or a primary button", () => {
  const cases: [string, WorkInput][] = [["names on", demoInput()], ["names off", demoInput("", { outbox: null })], ["nothing to do", demoInput("?clear=1")], ["payroll blocked", demoInput("?payroll=block")], ["approved", demoInput("?payroll=approved")]];
  describe.each(cases)("%s", (_n, input) => {
    const w = buildWork(input);
    it("every entry has its kind's owner, one part and its own id", () => {
      expect(new Set(w.entries.map((e) => e.id)).size).toBe(w.entries.length);
      for (const e of w.entries) expect(e.lane).toBe(OWNER[e.kind]);
      for (const s of WORK_SCREENS) for (const who of PEOPLE) {
        const v = view(w, who, s), all = [...v.needs, ...v.waiting, ...v.closed];
        expect(new Set(all).size).toBe(all.length);
        expect(all.every((e) => e.lane === who)).toBe(true);
      }
    });
    it("each entry is on a screen, and everything on yours is reachable as the other person", () => {
      for (const e of w.entries) expect(e.screens.some((s) => { const v = view(w, e.lane, s); return [...v.needs, ...v.waiting, ...v.closed].includes(e); })).toBe(true);
    });
    it("every thing that needs someone is on Today or Books", () => {
      for (const who of PEOPLE) {
        const today = [...view(w, who, "today").needs, ...view(w, who, "tx").needs], all = w.entries.filter((e) => e.lane === who && e.part === "needs");
        const missing = all.filter((e) => !today.includes(e));
        for (const e of missing) expect(e.kind === "kit" && e.rows.some((d) => today.some((t) => t.kind === "deadline" && t.deadline.id === d.id))).toBe(true);
      }
    });
    it("badge, index and heading are one number, and lacquer only on Due, Payroll run and Books with something overdue", () => {
      for (const who of PEOPLE) for (const s of WORK_SCREENS) {
        const b = badge(w, who, s), v = view(w, who, s);
        expect(b.count).toBe(v.needs.length);
        expect(b.late).toBe((s === "deadlines" || s === "payroll" || s === "tx") && v.needs.some((e) => e.late));
      }
      expect(badge(w, "Julie", "deadlines")).toEqual({ count: 0, late: false });
      expect(badge(w, "Wade", "reports")).toEqual({ count: 0, late: false });
    });
    it("the lead has an action of its own: never a check-off, a doubtful deposit or a bank line", () => {
      for (const who of PEOPLE) for (const s of WORK_SCREENS) {
        const e = leadOf(view(w, who, s));
        if (!e) continue;
        expect(e.lane).toBe(who);
        expect(["bank", "draft", "blocker", "client", "address", "unlinked"]).not.toContain(e.kind);
        if (e.kind === "deadline") expect(!!e.kit || e.toPayroll).toBe(true);
        if (e.kind === "match") expect(e.match.confidence).toBe("high");
      }
    });
    it("the fence on Today accounts for every entry of the other person's Today", () => {
      for (const who of PEOPLE) {
        const v = view(w, otherLane(who), "today"), listed = fenceLines(v).flatMap((l) => l.entries);
        expect(new Set(listed)).toEqual(new Set([...v.needs, ...v.waiting, ...v.closed]));
        expect(listed).toHaveLength(v.needs.length + v.waiting.length + v.closed.length);
      }
    });
  });
});

describe("nothing in the published data disappears", () => {
  const input = demoInput(), w = buildWork(input);
  const has = (f: (e: Entry) => boolean) => w.entries.some(f);
  it("every bank line, deadline, kit, payment, proposal, blocker and client is an entry", () => {
    for (const t of input.txs) expect(has((e) => e.kind === "bank" && e.tx === t)).toBe(true);
    for (const d of input.deadlines) expect(has((e) => (e.kind === "deadline" && e.deadline.id === d.id) || (e.kind === "run" && d.id === "I1"))).toBe(true);
    for (const k of input.kits.filter((x) => x.id !== "TIES")) expect(has((e) => e.kind === "kit" && e.kit === k)).toBe(true);
    for (const l of input.payroll!.legs) expect(has((e) => e.kind === "leg" && e.leg === l)).toBe(true);
    for (const m of input.matches!.filter((x) => x.status === "proposed")) expect(has((e) => e.kind === "match" && e.match === m)).toBe(true);
    expect(w.entries.filter((e) => e.kind === "blocker" || e.kind === "client")).toHaveLength(input.closeBlockers.length + input.onboarding!.length);
  });
  it("every draft, open and recently paid invoice and every email is an entry, once", () => {
    for (const i of input.invoices.filter((x) => ["DRAFT", "SENT", "ISSUED"].includes(x.status) || (x.status === "PAID" && x.paidOn >= "2030-02-13"))) {
      expect(w.entries.filter((e) => e.id === "invoice:" + i.number)).toHaveLength(1);
    }
    for (const o of input.outbox!) expect(has((e) => e.kind === "mail" && e.item === o)).toBe(true);
  });
  it("the demo shows every visit state, and every deadline state", () => {
    expect(new Set(input.upcoming!.map((r) => r.state))).toEqual(new Set(UP_STATES));
    expect(new Set(parseDeadlines(demoDeadlines(TODAY), TODAY).map((d) => d.state))).toEqual(new Set(["done", "open", "blocked", "verify", "undated", "exempt"]));
  });
});

describe("order", () => {
  const order = (who: Who) => [...new Set(view(buildWork(demoInput()), who, who === "Julie" ? "today" : "tx").needs.map((e) => e.group))];
  it("Julie: at the visit today, emails, other visits, drafts, fixes", () => expect(order("Julie")).toEqual(["visitToday", "mails", "visits", "drafts", "links", "outside"]));
  it("Wade: the late run and payments, deadlines, kits, deposits, bank lines, fixes", () => {
    expect(order("Wade")).toEqual(["run", "legs", "deadlines", "kits", "deposits", "bank", "outside"]);
    const w = build({ payroll: run(), deadlines: [dl("open", -2), dl("open", 3, { id: "X2" })] }); // a run that is not late comes after what is
    expect(view(w, "Wade", "tx").needs.map((e) => [e.kind, e.late])).toEqual([["deadline", true], ["run", false], ["deadline", false]]);
    expect(leadOf(view(w, "Wade", "tx"))?.kind).toBe("run"); // a check-off is never the lead
  });
  it("canLead", () => expect(canLead(only({ matches: [match({ confidence: "medium" })] }))).toBe(false));
  it("booksSoon includes late/due-soon items and never deposits without a due date", () => {
    const w = build({
      matches: [match({})],
      deadlines: [dl("open", -2, { id: "L1" }), dl("open", 5, { id: "S1" }), dl("open", 20, { id: "F1" })],
    });
    expect(booksSoon(w, TODAY).map((e) => e.id)).toEqual(["deadline:L1|2030", "deadline:S1|2030"]);
  });
});

describe("a list that could not load is said, never shown as empty", () => {
  const w = build({ upcoming: null, outbox: null, outboxNote: "The email previews could not load.", matches: null, matchesFailed: true, onboarding: null, onboardingFailed: true });
  it("in its owner's lists", () => {
    expect(view(w, "Julie", "ar").failures.map((f) => f.id)).toEqual(["mails"]);
    expect(view(w, "Julie", "today").failures.map((f) => f.id)).toEqual(["visits", "mails"]);
    expect(view(w, "Wade", "tx").failures.map((f) => f.id)).toEqual(["deposits", "clients"]);
    expect(view(w, "Wade", "tx").empty).toBe(false);
  });
  it("and on the other person's Today", () => {
    expect(fenceLines(view(w, "Wade", "tx")).map((l) => [l.key, l.failure])).toEqual([["deposits", "Deposits could not load. Tap Refresh."], ["outside", "Clients to set up could not load. Tap Refresh."]]);
  });
});

describe("no-email drafted upcoming row", () => {
  const row: UpcomingRow = {
    key: "V-noemail", code: "Customer F", billing: "none", start: "2030-03-14T13:00-08:00", end: "2030-03-14T14:00-08:00",
    hours: 1, visits: 1, amount: 200, invoiceDate: "2030-03-14", readyAt: "2030-03-14T14:00-08:00", state: "DRAFTED",
    number: "3551", note: "", fingerprint: "fp-3551", published: "", visitNotes: [],
    pdf: "https://example.com/3551.pdf", email: "N",
  };
  it("creates a draft entry in needs/drafts without a duplicate waiting row", () => {
    const w = build({ upcoming: [row] });
    expect(w.entries.filter((e) => e.id === "visit:V-noemail")).toHaveLength(0);
    const drafts = w.entries.filter((e) => e.kind === "draft" && e.invoice.number === "3551");
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ part: "needs", group: "drafts" });
    if (drafts[0].kind === "draft") expect(drafts[0].visit?.pdf).toBe("https://example.com/3551.pdf");
  });
  it("respects the marked map", () => {
    const w = build({ upcoming: [row], marked: new Map([["3551", "MARK_ISSUED"]]) });
    const d = w.entries.find((e) => e.kind === "draft" && e.invoice.number === "3551");
    expect(d).toMatchObject({ part: "waiting", group: "goout", marked: "MARK_ISSUED" });
  });
});
