// `App Week`, written by the Apps Script (Week.gs): today and the next seven days, one row per stop with the drive to it,
// then a HOME row for the drive back. Codes, times, miles and minutes only. Pure and tested.
import { text, toNumber, type Grid } from "./parse.ts";
import { addDays, pacificToday } from "./upcoming.ts";

export const WEEK_TAB = "App Week";
export const WEEK_HEAD = ["Date", "Start", "End", "Codes", "Kind", "Minutes", "Miles", "Problem", "Published"] as const;

export interface Drive { minutes: number; miles: number }
export interface Stop {
  start: string; end: string; // Pacific, with offset
  codes: string[]; kind: "VISIT" | "UNLINKED" | "CANCELLED";
  drive: Drive | null; // from the stop before, or home; null = not known
  problem: "" | "NO_ADDRESS" | "NO_ROUTE";
  free: number | null; // minutes between the stop before and this one, when that is less than the drive (negative: they overlap)
}
export interface PlanDay { stops: Stop[]; home: Drive | null }
export interface Plan { days: Map<string, PlanDay>; from: string; through: string } // the dates it covers

const CODE_RE = /^Customer [A-Z0-9]{1,3}$/;
const minutesBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 60_000);

export function parseWeek(grid: Grid | null | undefined): Plan | null {
  if (!grid || grid.length < 2) return null;
  const head = (grid[0] ?? []).map(text);
  const at = (r: unknown[], h: string) => { const i = head.indexOf(h); return i < 0 ? "" : text(r[i]); };
  const days = new Map<string, PlanDay>();
  let published = "";
  for (const r of grid.slice(1)) {
    if (!Array.isArray(r)) continue;
    const date = at(r, "Date"), kind = at(r, "Kind");
    if (!date) continue;
    published = at(r, "Published") || published;
    const day = days.get(date) ?? { stops: [], home: null };
    days.set(date, day);
    const minutes = toNumber(at(r, "Minutes")), miles = toNumber(at(r, "Miles"));
    const drive = minutes === null || miles === null ? null : { minutes, miles };
    if (kind === "HOME") { day.home = drive; continue; }
    if (kind !== "VISIT" && kind !== "UNLINKED" && kind !== "CANCELLED") continue;
    const start = at(r, "Start"), end = at(r, "End"), problem = at(r, "Problem");
    if (!start) continue;
    day.stops.push({
      start, end, kind, drive, codes: at(r, "Codes").split(",").map((c) => c.trim()).filter((c) => CODE_RE.test(c)),
      problem: problem === "NO_ADDRESS" || problem === "NO_ROUTE" ? problem : "", free: null,
    });
  }
  const at0 = new Date(published);
  if (!published || Number.isNaN(at0.getTime())) return null;
  for (const day of days.values()) {
    day.stops.sort((a, b) => a.start.localeCompare(b.start));
    let before: Stop | undefined;
    for (const s of day.stops) {
      if (s.kind === "CANCELLED") continue;
      if (before) {
        const free = minutesBetween(before.end, s.start);
        if (free < 0 || (s.drive && s.drive.minutes > free)) s.free = free;
      }
      if (!before || s.end > before.end) before = s;
    }
  }
  const from = pacificToday(at0);
  return { days, from, through: addDays(from, 7) };
}

/** That day's stops, empty when it has none; undefined when the plan does not reach it (say nothing about it from here). */
export function planDay(plan: Plan | null, date: string): PlanDay | undefined {
  if (!plan || date < plan.from || date > plan.through) return undefined;
  return plan.days.get(date) ?? { stops: [], home: null };
}

export interface DayTotal { stops: number; miles: number; minutes: number; whole: boolean }

/** Visits and driving for one day. `whole` is false when any drive is unknown, so the figure is a floor. */
export function dayTotal(day: PlanDay): DayTotal {
  const moving = day.stops.filter((s) => s.kind !== "CANCELLED" && !(s.kind === "UNLINKED" && !s.drive && !s.problem));
  const drives = [...moving.map((s) => s.drive), ...(moving.length ? [day.home] : [])];
  return {
    stops: day.stops.filter((s) => s.kind === "VISIT").length,
    miles: Math.round(drives.reduce((a, d) => a + (d?.miles ?? 0), 0) * 10) / 10,
    minutes: drives.reduce((a, d) => a + (d?.minutes ?? 0), 0),
    whole: drives.every((d) => d !== null),
  };
}

export const driveTime = (minutes: number): string =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;

/** "38 min, 18.4 mi" */
export const driveWords = (d: Drive): string => `${driveTime(d.minutes)}, ${d.miles} mi`;

/** "34.5 mi, 1 h 20 min driving", or "" when no drive is known. */
export function totalWords(t: DayTotal): string {
  if (!t.minutes && !t.miles) return "";
  // The figures keep their units on one line (no-break spaces).
  return `${t.whole ? "" : "at least "}${t.miles}\u00a0mi, ${driveTime(t.minutes).replaceAll(" ", "\u00a0")} driving`;
}
