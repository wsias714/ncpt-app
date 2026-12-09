// Mileage from 1/1/2027 (`App Mileage`, written by Python, codes only). Julie never confirms mileage on its own:
// tapping Create invoice on a visit confirms that visit's miles (Python reads the DRAFT_VISIT row in App Send), so the
// invoice step is the only step. The Mileage screen edits each patient's miles; an edit is one appended row on
// `App Mileage Set` [Code, After, Miles, Weekday, Who, When] and the latest row per Code+After+Weekday wins.
// After blank = one-way miles from home; After = a code or a place = miles from there; Code START + After place +
// Weekday = that weekday's day starts at the place (e.g. Tue from the grandparents').
import { text, toNumber, type Grid } from "./parse.ts";
import type { Who } from "./who.ts";

export const MILEAGE_TAB = "App Mileage";
export const MILEAGE_SET_TAB = "App Mileage Set";
export const START_CODE = "START";
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface MileageVisit {
  key: string; code: string; date: string; time: string;
  miles: number | null; estimated: boolean; missing: string; confirmed: boolean;
}
export interface MileageSetting { code: string; after: string; miles: number | null; weekday: string }
export interface MileageData { visits: Map<string, MileageVisit>; settings: MileageSetting[] }

const CODE_RE = /^Customer [A-Z0-9]{1,3}$/;

export function parseMileage(grid: Grid | null | undefined): MileageData {
  const out: MileageData = { visits: new Map(), settings: [] };
  if (!grid || grid.length < 2) return out;
  const head = (grid[0] ?? []).map(text);
  const at = (r: unknown[], h: string) => { const i = head.indexOf(h); return i < 0 ? "" : text(r[i]); };
  for (const r of grid.slice(1)) {
    if (!Array.isArray(r)) continue;
    const kind = at(r, "Kind"), code = at(r, "Code");
    if (kind === "visit" && CODE_RE.test(code) && at(r, "Key")) {
      out.visits.set(at(r, "Key"), {
        key: at(r, "Key"), code, date: at(r, "Date"), time: at(r, "Time"), miles: toNumber(at(r, "Miles")),
        estimated: at(r, "Estimated") === "yes", missing: at(r, "Missing"), confirmed: at(r, "Confirmed") === "yes",
      });
    } else if (kind === "setting" && (CODE_RE.test(code) || code === START_CODE)) {
      out.settings.push({ code, after: at(r, "After"), miles: toNumber(at(r, "Miles")), weekday: at(r, "Weekday") });
    }
  }
  return out;
}

const mi = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} mi`;

/** The small note beside Create invoice: what this visit's mileage is and that creating the invoice confirms it. */
export function mileageNote(v: MileageVisit | undefined): string {
  if (!v) return "";
  if (v.miles === null) return v.missing ? `Mileage: enter ${v.missing.replace(/^.*?: /, "")} for ${v.code} on the Mileage screen` : "";
  if (v.confirmed) return `Mileage ${mi(v.miles)} counted`;
  return `Mileage ${mi(v.miles)}${v.estimated ? " (estimated from the standard)" : ""}, counted when you create the invoice`;
}

/** Codes to list on the Mileage screen: every code with a setting or an upcoming visit, in order. */
export function mileageCodes(d: MileageData): string[] {
  const s = new Set<string>();
  for (const x of d.settings) if (x.code !== START_CODE) s.add(x.code);
  for (const v of d.visits.values()) s.add(v.code);
  return [...s].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export const homeMiles = (d: MileageData, code: string): number | null =>
  d.settings.find((s) => s.code === code && !s.after)?.miles ?? null;
export const legs = (d: MileageData, code: string): MileageSetting[] =>
  d.settings.filter((s) => s.code === code && !!s.after);
export const dayStarts = (d: MileageData): MileageSetting[] => d.settings.filter((s) => s.code === START_CODE);

/** [Code, After, Miles, Weekday, Who, When]: one appended edit. Miles must be a number of 0 or more. */
export function mileageSetRow(code: string, after: string, miles: number, weekday: string, who: Who, now: Date = new Date()): string[] {
  if (!Number.isFinite(miles) || miles < 0) throw new Error("Miles must be a number, 0 or more");
  return [code.trim(), after.trim(), String(Math.round(miles * 10) / 10), weekday.trim(), who, now.toISOString()];
}

/** A day-start row: that weekday's trips start at `place` (Miles unused, 0). */
export function dayStartRow(weekday: string, place: string, who: Who, now: Date = new Date()): string[] {
  return [START_CODE, place.trim(), "0", weekday.trim(), who, now.toISOString()];
}

export const mileageSetKey = (s: { code: string; after: string; weekday: string }) => `${s.code}|${s.after}|${s.weekday}`;
