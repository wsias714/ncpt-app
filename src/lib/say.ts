// The words and dates the screens use: pure, no names (codes are swapped for names at display time).
// Dates: "Mon 12/28" near names, "Mon, Dec 28" on tax items, never 2026-12-28.
import { dayLabel, type Deadline } from "./deadlines.ts";
import { daysBetween, IGNORE, isIgnored, isPending, money, newCategoryName, type ArItem, type Decision, type Match, type Tx } from "./parse.ts";
import type { Leg } from "./payroll.ts";
import { addressMissing, dayShort, isMonthly, md, monthName, noteMissing, NOTE_FIELDS, timeRange, type UpcomingRow, type VisitNote } from "./upcoming.ts";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const plural = (n: number, one: string, many = one + "s"): string => `${n} ${n === 1 ? one : many}`;
export const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : "");
/** Ends a published phrase with one full stop. */
export const stop = (s: string): string => (!s.trim() || /[.!?]$/.test(s.trim()) ? s.trim() : s.trim() + ".");

/** "Tuesday, December 29", with the year when it is not `year`. */
export function longDay(iso: string, year = iso.slice(0, 4)): string {
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso || "No date";
  return `${DAY[d.getUTCDay()]}, ${monthName(iso)} ${d.getUTCDate()}${iso.slice(0, 4) === year ? "" : ", " + iso.slice(0, 4)}`;
}
/** "Dec 22". */
export function shortDay(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${MON[Number(m[1]) - 1]} ${Number(m[2])}` : iso;
}
/** "November", or "November 2025" when it is not `year`. */
export const monthWords = (ym: string, year: string): string => (/^\d{4}-\d{2}/.test(ym) ? monthName(ym) + (ym.slice(0, 4) === year ? "" : " " + ym.slice(0, 4)) : ym);

/** "7 days late", "Today", "Tomorrow", "6 days". */
export const distance = (left: number): string => (left < 0 ? `${plural(-left, "day")} late` : left === 0 ? "Today" : left === 1 ? "Tomorrow" : `${left} days`);
/** "Due Mon, Jan 4, in 6 days" / "Due Sat, Dec 26, 3 days late". */
export const dueWords = (due: string, left: number): string =>
  `Due ${dayLabel(due)}, ${left < 0 ? distance(left) : left <= 1 ? distance(left).toLowerCase() : "in " + distance(left)}`;

/** "Insurer portal, state". The published level is a word, or a bare number that needs saying. */
export const methodWords = (d: Pick<Deadline, "method" | "level">): string => [d.method, /^\d/.test(d.level) ? `level ${d.level}` : d.level].filter(Boolean).join(", ");
/** What a deadline is for, how it is done, and any note, as short sentences. */
export const deadlineWords = (d: Deadline): string => [
  d.period ? `For ${d.period}.` : "", stop(methodWords(d)),
  d.rolled && d.rawDue && d.rawDue !== d.due ? `Moved from ${dayLabel(d.rawDue)}.` : "",
  d.state !== "blocked" && d.verify ? `To verify: ${stop(d.verify)}` : "", stop(d.note),
].filter(Boolean).join(" ");

/** What an unpaid invoice waits for, at the right of its row. */
export function owedWords(i: ArItem, today: string): string {
  const left = i.due ? daysBetween(today, i.due) : null;
  if (left !== null && left < 0) return distance(left);
  if (left === 0) return "Due today";
  return i.ageDays === null ? "" : plural(i.ageDays, "day");
}
export const owedDetail = (i: ArItem): string =>
  [`Invoice ${i.number}`, `${i.status === "ISSUED" ? "issued" : "sent"}${i.invoiceDate ? " " + md(i.invoiceDate) : ""}`, i.due ? `due ${md(i.due)}` : ""].filter(Boolean).join(", ");

export interface NoteWords { text: string; late: boolean; good: boolean }
/** The state of one visit note. Lacquer only when something is missing that billing or the record needs. */
export function noteWords(v: VisitNote): NoteWords {
  const blank = v.blank ?? [];
  if (!v.filed) return { text: v.over ? "No note yet" : "", late: v.over, good: false };
  if (blank.length === NOTE_FIELDS.length) return { text: "Note filed with nothing typed", late: true, good: false };
  if (blank.length) return { text: `Note filed, blank: ${blank.join(", ")}`, late: blank.includes("Subjective") || blank.includes("Assessment"), good: false };
  return v.blank === null ? { text: "Note filed, fields not checked", late: false, good: false } : { text: "Note complete", late: false, good: true };
}
/** The address half of the visit check; "" when it does not matter (a past visit before 2027). */
export const addressWords = (v: VisitNote): string => (v.address ? "The address is on the calendar" : addressMissing(v) ? "No address on the calendar" : "");
/** A month's folded line: "2 of 3 notes filed, 1 to check". */
export function monthNotes(notes: VisitNote[]): { text: string; toCheck: number } {
  const over = notes.filter((v) => v.over), toCheck = notes.filter((v) => noteWords(v).late || addressMissing(v)).length;
  return { text: `${over.filter((v) => v.filed).length} of ${plural(over.length, "note")} filed${toCheck ? `, ${toCheck} to check` : ""}`, toCheck };
}
export const unnoted = (r: UpcomingRow): boolean => r.visitNotes.some(noteMissing);

/** "Visit today, 8:00-9:00" / "Visit Mon 12/28, 9:00-10:30" / "November, 5 visits, 7.5 h". */
export function visitWhen(r: UpcomingRow, today: string): string {
  if (isMonthly(r)) return `${monthName(r.invoiceDate || r.start)}, ${monthSoFar(r)}`;
  const day = r.start.slice(0, 10) === today ? "today" : dayShort(r.start);
  return ["Visit " + day, timeRange(r.start, r.end)].filter(Boolean).join(", ");
}
export const monthSoFar = (r: UpcomingRow): string => `${plural(r.visits ?? 0, "visit")}, ${r.hours ?? 0} h`;
/** The time as a coming visit's second line reads it: "Today, 6:00-7:00 pm" / "Wed 12/30, 11:30 am-1:00 pm". */
export const comingWhen = (r: UpcomingRow, today: string): string =>
  [r.start.slice(0, 10) === today ? "Today" : dayShort(r.start), timeRange(r.start, r.end)].filter(Boolean).join(", ");
/** "8:00 am". */
export function clockWords(start: string): string {
  const m = /T(\d{2}):(\d{2})/.exec(start);
  return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) >= 12 ? "pm" : "am"}` : "";
}
const handOverNote = (p: string) => /^hand it over\b/i.test(p);
/** The script's own note, less what the screen already says better (the note check, the hand-over steps, a month's running total). */
export function scriptNote(r: UpcomingRow): string {
  const own = isMonthly(r) ? r.note.replace(/^.*?ready [\d/]+;?\s*/i, "") : r.note;
  return own.split("; ").map((p) => p.trim())
    .filter((p) => p && !handOverNote(p) && !(r.visitNotes.length && /no visit note yet|without a visit note/i.test(p)))
    .map(stop).join(" ");
}

export interface LineItem { what: string; how: string }
/** The Outbox `Lines` cell ("12/28/2026 x1.5 @ $200.00; ...") as rows. A dated line is a visit, so its quantity is hours. */
export function lineItems(lines: string): LineItem[] {
  return lines.split(/;\s*/).filter((s) => s.trim()).map((s) => {
    const m = /^(.*?)\s+x([\d.]+)\s+@\s+(\S+)$/.exec(s.trim());
    if (!m) return { what: s.trim(), how: "" };
    const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(m[1]);
    return d ? { what: dayShort(`${d[3]}-${d[1].padStart(2, "0")}-${d[2].padStart(2, "0")}`), how: `${m[2]} h at ${m[3]}` } : { what: m[1], how: `${m[2]} at ${m[3]}` };
  });
}

const PAY: Record<string, string> = { cash_paycheck: "Pay the cash paycheck", eftps: "Pay the EFTPS deposit", edd: "Pay the CA EDD deposit", ascensus: "Pay the 401k contribution" };
export const payTitle = (l: Leg): string => PAY[l.key] ?? `Pay: ${l.label}`;
export const legLabel = (l: Leg): string => l.label.replace(" / ", ", ");

/** "+0.50" -> "$0.50 over". */
export function varianceWords(v: string): string {
  const m = /^([+-]?)\$?([\d,]+(?:\.\d+)?)$/.exec(v.trim());
  return !v.trim() ? "" : m ? `The deposit is $${m[2]} ${m[1] === "-" ? "short" : "over"}.` : `Variance ${v}.`;
}
/** Why a medium or low match is in doubt, for the card and again on its confirm sheet. */
export const doubtWords = (m: Match): string => [`${cap(m.confidence)} confidence.`, stop(m.why), varianceWords(m.variance)].filter(Boolean).join(" ");

/** A month's blocker as published ("2026-12: Checking: bank rec UNEXPLAINED (12.0)"), with the month in words. */
export function blockerWords(b: string, year: string): string {
  const words = b.replace(/bank rec UNEXPLAINED \((-?[\d.]+)\)/, (_, n: string) => `bank rec is off by ${money(Number(n))}`);
  const m = /^(\d{4}-\d{2}):\s*(.*)$/.exec(words);
  return m ? `${monthWords(m[1], year)}: ${m[2]}` : cap(words);
}

/** Where a bank line stands, as its category column says it. */
export function bankWords(tx: Tx, latest: Map<string, Decision>, accounts: Map<string, string>): { text: string; todo: boolean } {
  if (isPending(tx, latest)) return { text: `Pending: ${bookingTarget(latest.get(tx.entry)?.account ?? "", accounts)}`, todo: false };
  if (isIgnored(tx)) return { text: /^ignored/i.test(tx.category) ? tx.category : "Ignored", todo: false };
  if (tx.status === "review" || !tx.code) return { text: tx.category ? `Needs booking, ${tx.category}` : "Needs booking", todo: true };
  return { text: [tx.category, tx.locked ? "closed month" : "", tx.appliedTo ? tx.appliedTo[0].toLowerCase() + tx.appliedTo.slice(1) : ""].filter(Boolean).join(", "), todo: false };
}
export const bookingTarget = (account: string, accounts: Map<string, string>): string =>
  account.toUpperCase() === IGNORE ? "ignore" : accounts.get(account) ?? newCategoryName(account) ?? "new category";
/** The left column of today's visits. */
export const timeOf = (start: string): string => clockWords(start) || "Today";
/** "Feb 2030" for 2030-02. */
export function shortMonth(ym: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ym);
  return m ? `${MON[Number(m[2]) - 1]} ${m[1]}` : ym;
}
