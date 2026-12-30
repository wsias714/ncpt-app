import { describe, expect, it } from "vitest";
import { demoWeekFor } from "./demo.ts";
import { dayTotal, parseWeek, planDay, totalWords, WEEK_HEAD } from "./week.ts";

const PUB = "2030-03-15T17:00:00.000Z";
const row = (date: string, from: string, to: string, codes: string, kind = "VISIT", minutes = "", miles = "", problem = "") =>
  [date, from && `${date}T${from}-07:00`, to && `${date}T${to}-07:00`, codes, kind, minutes, miles, problem, PUB];
const plan = (...rows: string[][]) => parseWeek([[...WEEK_HEAD], ...rows])!;

describe("the week planner", () => {
  it("keeps a shared slot as one stop, in time order, and totals the drives with the way home", () => {
    const p = plan(row("2030-03-18", "13:00", "14:00", "Customer B", "VISIT", "30", "16"),
      row("2030-03-18", "10:30", "11:30", "Customer D, Customer BL", "VISIT", "38", "18.4"), row("2030-03-18", "", "", "", "HOME", "40", "19"));
    const day = planDay(p, "2030-03-18")!;
    expect(day.stops.map((s) => s.codes)).toEqual([["Customer D", "Customer BL"], ["Customer B"]]);
    expect(dayTotal(day)).toEqual({ stops: 2, miles: 53.4, minutes: 108, whole: true });
    expect(totalWords(dayTotal(day))).toBe("53.4\u00a0mi, 1\u00a0h\u00a048\u00a0min driving");
  });
  it("flags a gap shorter than the drive and an overlap, ignoring a cancelled stop", () => {
    const day = planDay(plan(row("2030-03-18", "10:00", "11:00", "Customer A", "VISIT", "10", "4"),
      row("2030-03-18", "11:00", "12:00", "Customer C", "CANCELLED"), row("2030-03-18", "11:15", "12:00", "Customer B", "VISIT", "30", "16"),
      row("2030-03-18", "11:45", "12:30", "Customer E", "VISIT", "0", "0")), "2030-03-18")!;
    expect(day.stops.map((s) => s.free)).toEqual([null, null, 15, -15]);
  });
  it("says a total is a floor when a drive is unknown", () => {
    const day = planDay(plan(row("2030-03-18", "09:00", "10:00", "Customer A", "VISIT", "", "", "NO_ADDRESS"), row("2030-03-18", "", "", "", "HOME", "20", "8")), "2030-03-18")!;
    expect(totalWords(dayTotal(day))).toBe("at least 8\u00a0mi, 20\u00a0min driving");
  });
  it("covers only the days the script has published, so a stale plan is not read as an empty day", () => {
    const p = plan(row("2030-03-18", "09:00", "10:00", "Customer A"));
    expect(planDay(p, "2030-03-19")).toEqual({ stops: [], home: null });
    expect(planDay(p, "2030-03-23")).toBeUndefined();
    expect(parseWeek([[...WEEK_HEAD]])).toBeNull();
  });
  it("reads the demo's made-up week", () => expect(parseWeek(demoWeekFor("", "2030-03-15"))!.days.size).toBeGreaterThan(3));
});
