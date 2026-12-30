import { describe, expect, it } from "vitest";
import { monthLines, sumLines, weekAhead } from "./ahead.ts";
import type { UpcomingRow } from "./upcoming.ts";
import type { Entry } from "./work.ts";

const TODAY = "2030-03-15";
const row = (p: Partial<UpcomingRow>): UpcomingRow => ({
  key: "k", code: "Customer A", billing: "per_visit", start: "2030-03-16T09:00-08:00", end: "2030-03-16T10:00-08:00",
  hours: 1, visits: 1, amount: 200, invoiceDate: "", readyAt: "", state: "UPCOMING", number: "", note: "", fingerprint: "f",
  published: "", visitNotes: [], ...p,
});
const owed = (number: string, due: string, part = "waiting") =>
  ({ kind: "owed", id: "invoice:" + number, lane: "Julie", part, invoice: { number, due, code: "Customer B", amount: 450 } }) as unknown as Entry;
const deadline = (due: string) => ({ kind: "deadline", id: "deadline:x", lane: "Wade", part: "waiting", deadline: { due, title: "Form 941" } }) as unknown as Entry;

describe("week ahead", () => {
  const rows = [row({}), row({ key: "far", start: "2030-03-23T09:00-07:00" }), row({ key: "today", start: "2030-03-15T09:00-08:00" })];
  const entries = [owed("9101", "2030-03-18"), owed("9102", "2030-03-30"), owed("9103", "2030-03-17", "closed"), deadline("2030-03-18")];

  it("covers tomorrow through seven days out, without today", () => {
    const w = weekAhead(rows, entries, "Julie", TODAY);
    expect(w.map((d) => d.date)).toEqual(["16", "17", "18", "19", "20", "21", "22"].map((d) => "2030-03-" + d));
    expect(w.flatMap((d) => d.visits)).toEqual([{ time: "2030-03-16T09:00-08:00", codes: ["Customer A"] }]);
  });
  it("shows only your own dated items: the two lanes never mix", () => {
    const due = (who: "Julie" | "Wade") => weekAhead(rows, entries, who, TODAY).flatMap((d) => d.dated.map((x) => x.what));
    expect(due("Julie")).toEqual(["Payment due, invoice 9101"]);
    expect(due("Wade")).toEqual(["Form 941"]);
  });
});

describe("months", () => {
  const client = (month: string, visits: number, hours: number) => ({ month, code: "Customer A", invoiced: 0, collected: 0, visits, invoices: 1, hours });
  const rows = [
    row({ state: "READY", start: "2030-03-02T09:00-08:00", invoiceDate: "2030-03-02", hours: 1.5 }),
    row({ state: "READY", start: "2030-03-03T09:00-08:00", invoiceDate: "2030-03-03", note: "Calendar says cancel: not drafted by itself" }),
    row({ state: "DRAFTED", start: "2030-02-28T09:00-08:00", invoiceDate: "2030-02-28" }),
    row({ billing: "monthly", start: "2030-03-04T09:00-08:00", invoiceDate: "2030-03-01", visits: 3, hours: 4.5 }),
    row({ state: "SENT", start: "2030-03-05T09:00-08:00", invoiceDate: "2030-03-05" }), // already in the invoiced history
    row({ state: "READY", start: "2030-03-20T09:00-08:00", invoiceDate: "2030-03-20" }), // not made yet
  ];
  const monthly = [{ month: "2030-03", income: 900 }, { month: "2030-02", income: 100 }] as never;

  it("adds visits not yet invoiced to the invoiced ones, once each", () => {
    const lines = monthLines("2030", [client("2030-03", 5, 6), client("2030-02", 2, 3)], monthly, rows, TODAY);
    expect(lines).toEqual([
      { month: "2030-03", visits: 9, hours: 12, open: 4, income: 900 },
      { month: "2030-02", visits: 3, hours: 4, open: 1, income: 100 },
      { month: "2030-01", visits: 0, hours: 0, open: 0, income: 0 },
    ]);
    expect(sumLines(lines)).toEqual({ visits: 12, hours: 16, open: 5, income: 1000 });
  });
  it("shows all twelve months of a past year", () => expect(monthLines("2029", [], [], [], TODAY)).toHaveLength(12));
});
