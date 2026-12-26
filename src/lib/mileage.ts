// Mileage from 1/1/2027 (`App Mileage`, written by the Apps Script from filed visit notes and calendar locations; codes
// only). Nothing is typed in the app. The one override, "Went home first", is one appended row on `App Mileage Set`
// [HOMEFIRST, visit key, 1 | 0, "", Who, When]; the latest row per key wins and the script recounts within the hour.
import { text, toNumber, type Grid } from "./parse.ts";
import type { Who } from "./who.ts";

export const MILEAGE_TAB = "App Mileage";
export const MILEAGE_SET_TAB = "App Mileage Set";

export interface MileageVisit {
  key: string; code: string; date: string; time: string;
  miles: number | null; missing: string; homeFirst: boolean; canGoHome: boolean;
}
export interface MileageData { visits: Map<string, MileageVisit> }

const CODE_RE = /^Customer [A-Z0-9]{1,3}$/;

export function parseMileage(grid: Grid | null | undefined): MileageData {
  const out: MileageData = { visits: new Map() };
  if (!grid || grid.length < 2) return out;
  const head = (grid[0] ?? []).map(text);
  const at = (r: unknown[], h: string) => { const i = head.indexOf(h); return i < 0 ? "" : text(r[i]); };
  for (const r of grid.slice(1)) {
    if (!Array.isArray(r)) continue;
    const key = at(r, "Key"), code = at(r, "Code");
    // "unlinked": a filed visit whose client is not set up in the books; it was still driven
    if (at(r, "Kind") !== "visit" || !(code === "unlinked" || CODE_RE.test(code)) || !key) continue;
    out.visits.set(key, {
      key, code, date: at(r, "Date"), time: at(r, "Time"), miles: toNumber(at(r, "Miles")), missing: at(r, "Missing"),
      homeFirst: at(r, "Home first") === "yes", canGoHome: at(r, "Can go home") === "yes",
    });
  }
  return out;
}

const mi = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} mi`;

/** The small note beside Create invoice. */
export const mileageNote = (v: MileageVisit | undefined): string =>
  v && v.miles !== null ? `Mileage ${mi(v.miles)} counted` : "";

/** Plain words for why a day is not counted yet. */
export function waitingReason(missing: string): string {
  if (/NO_LOCATION/.test(missing)) return "add the address to this calendar event";
  if (/NO_DISTANCE/.test(missing)) return "the address was not found, check it on the calendar";
  if (/BAD_EXTRA_MILES/.test(missing)) return "Extra miles on the task is not a number";
  return "waiting on another visit that day";
}

export interface MileageDay { date: string; total: number; waiting: boolean; visits: MileageVisit[] }

/** Newest day first, visits in time order. */
export function mileageDays(d: MileageData): MileageDay[] {
  const by = new Map<string, MileageVisit[]>();
  for (const v of d.visits.values()) by.set(v.date, [...(by.get(v.date) ?? []), v]);
  return [...by.keys()].sort().reverse().map((date) => {
    const visits = by.get(date)!.sort((a, b) => a.time.localeCompare(b.time));
    return {
      date, visits, waiting: visits.some((v) => !!v.missing),
      total: Math.round(visits.reduce((s, v) => s + (v.miles ?? 0), 0) * 10) / 10,
    };
  });
}

/** One appended override row. */
export function homeFirstRow(key: string, on: boolean, who: Who, now: Date = new Date()): string[] {
  return ["HOMEFIRST", key, on ? "1" : "0", "", who, now.toISOString()];
}
