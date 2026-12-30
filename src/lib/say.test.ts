import { describe, expect, it } from "vitest";
import type { Deadline } from "./deadlines.ts";
import type { ArItem, Match, Tx } from "./parse.ts";
import { bankWords, blockerWords, cap, clockWords, deadlineWords, distance, doubtWords, dueWords, lineItems, longDay, monthNotes, monthWords, noteWords, owedDetail, owedWords, plural, scriptNote, shortDay, shortMonth, stop, varianceWords, visitWhen } from "./say.ts";
import { NOTE_FIELDS, type UpcomingRow, type VisitNote } from "./upcoming.ts";

const T = "2030-03-15"; // a Friday
const note = (p: Partial<VisitNote> = {}): VisitNote => ({ date: T, code: "Customer A", over: true, filed: true, docId: "", blank: [], address: true, ...p });
const visit = (p: Partial<UpcomingRow> = {}): UpcomingRow => ({ key: "V-1", code: "Customer A", billing: "per_visit", start: `${T}T09:00-08:00`, end: `${T}T10:30-08:00`, hours: 1.5, visits: 1, amount: 300, invoiceDate: T, readyAt: "", state: "READY", number: "", note: "", fingerprint: "f", published: "", visitNotes: [], ...p });
const inv = (p: Partial<ArItem> = {}): ArItem => ({ number: "9104", code: "Customer A", invoiceDate: "2030-02-12", due: "2030-03-14", amount: 200, status: "SENT", source: "", ageDays: 31, paidOn: "", deposit: "", emailDraft: null, ...p });

describe("dates and distances", () => {
  it("are words, never 2030-03-15", () => {
    expect([longDay(T), longDay("2029-12-31", "2030"), longDay("")]).toEqual(["Friday, March 15", "Monday, December 31, 2029", "No date"]);
    expect([shortDay(T), shortMonth("2030-02"), monthWords("2030-02", "2030"), monthWords("2029-11", "2030")]).toEqual(["Mar 15", "Feb 2030", "February", "November 2029"]);
    expect([-7, -1, 0, 1, 6].map(distance)).toEqual(["7 days late", "1 day late", "Today", "Tomorrow", "6 days"]);
    expect(dueWords("2030-03-12", -3)).toBe("Due Tue, Mar 12, 3 days late");
    expect(dueWords(T, 0)).toBe("Due Fri, Mar 15, today");
    expect(dueWords("2030-03-20", 5)).toBe("Due Wed, Mar 20, in 5 days");
    expect([clockWords(`${T}T00:05`), clockWords(`${T}T12:00`), clockWords(`${T}T18:30`), clockWords(T)]).toEqual(["12:05 am", "12:00 pm", "6:30 pm", ""]);
  });
  it("small words", () => expect([plural(1, "visit"), plural(2, "visit"), cap("low"), stop("Done"), stop("Done."), stop(" ")]).toEqual(["1 visit", "2 visits", "Low", "Done.", "Done.", ""]));
});

describe("invoices and visits", () => {
  it("what an unpaid invoice waits for", () => {
    expect(owedWords(inv(), T)).toBe("1 day late");
    expect(owedWords(inv({ due: T }), T)).toBe("Due today");
    expect(owedWords(inv({ due: "2030-04-01" }), T)).toBe("31 days");
    expect(owedWords(inv({ due: "", ageDays: null }), T)).toBe("");
    expect(owedDetail(inv())).toBe("Invoice 9104, sent 2/12, due 3/14");
    expect(owedDetail(inv({ status: "ISSUED" }))).toContain("issued 2/12");
  });
  it("the visit note check", () => {
    expect(noteWords(note())).toEqual({ text: "Note complete", late: false, good: true });
    expect(noteWords(note({ filed: false }))).toEqual({ text: "No note yet", late: true, good: false });
    expect(noteWords(note({ filed: false, over: false })).text).toBe("");
    expect(noteWords(note({ blank: ["O2"] }))).toEqual({ text: "Note filed, blank: O2", late: false, good: false });
    expect(noteWords(note({ blank: ["Assessment"] })).late).toBe(true);
    expect(noteWords(note({ blank: [...NOTE_FIELDS] })).text).toBe("Note filed with nothing typed");
    expect(noteWords(note({ blank: null })).good).toBe(false);
    expect(monthNotes([note(), note({ filed: false }), note({ filed: false, over: false })])).toEqual({ text: "1 of 2 notes filed, 1 to check", toCheck: 1 });
  });
  it("when, and the script's own note without what the screen already says", () => {
    expect(visitWhen(visit(), T)).toBe("Visit today, 9:00-10:30");
    expect(visitWhen(visit({ billing: "monthly", visits: 3, hours: 4.5 }), T)).toBe("March, 3 visits, 4.5 h");
    expect(scriptNote(visit({ note: "Customer inactive; no visit note yet", visitNotes: [note()] }))).toBe("Customer inactive.");
    expect(scriptNote(visit({ note: "Customer inactive; no visit note yet" }))).toBe("Customer inactive. no visit note yet.");
  });
  it("line items as rows, and an odd one as it is", () => {
    expect(lineItems("12/28/2026 x1.5 @ $200.00; Supplies x2 @ $5.00; Something else")).toEqual([
      { what: "Mon 12/28", how: "1.5 h at $200.00" }, { what: "Supplies", how: "2 at $5.00" }, { what: "Something else", how: "" }]);
    expect(lineItems("")).toEqual([]);
  });
});

describe("Wade's words", () => {
  it("a deadline, a doubt, a blocker", () => {
    const d: Deadline = { id: "X", title: "T", domain: "", kind: "", period: "2030", due: "2030-03-18", rawDue: "2030-03-16", rolled: true, daysLeft: 3, state: "verify", blocker: "", method: "City portal", level: "local", verify: "Confirm the fee", bench: "", note: "" };
    expect(deadlineWords(d)).toBe("For 2030. City portal, local. Moved from Sat, Mar 16. To verify: Confirm the fee.");
    expect([varianceWords("+0.50"), varianceWords("-2.00"), varianceWords(""), varianceWords("odd")]).toEqual(["The deposit is $0.50 over.", "The deposit is $2.00 short.", "", "Variance odd."]);
    expect(doubtWords({ confidence: "low", why: "the payer is new", variance: "+0.50" } as Match)).toBe("Low confidence. the payer is new. The deposit is $0.50 over.");
    expect(blockerWords("2030-02: Checking: bank rec UNEXPLAINED (12.0)", "2030")).toBe("February: Checking: bank rec is off by $12.00");
    expect(blockerWords("3 entries in suspense", "2030")).toBe("3 entries in suspense");
  });
  it("where a bank line stands", () => {
    const tx: Tx = { entry: "b:1", date: T, account: "Checking", amount: -5, description: "X", code: "", category: "", status: "review", source: "", locked: false, appliedTo: "" };
    const names = new Map([["6200", "Supplies"]]);
    expect(bankWords(tx, new Map(), names)).toEqual({ text: "Needs booking", todo: true });
    expect(bankWords(tx, new Map([["b:1", { entry: "b:1", account: "6200", note: "", who: "Wade", when: "", status: "" }]]), names)).toEqual({ text: "Pending: Supplies", todo: false });
    expect(bankWords({ ...tx, status: "booked", code: "6200", category: "Supplies", locked: true }, new Map(), names).text).toBe("Supplies, closed month");
  });
});
