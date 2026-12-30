// Looking forward and back from Today: the next seven days, and the year month by month. Pure and tested.
import type { ClientRow } from "./clients.ts";
import type { MonthRow } from "./parse.ts";
import { legLabel } from "./say.ts";
import { addDays, isMonthly, type UpcomingRow } from "./upcoming.ts";
import type { Who } from "./who.ts";
import { agenda, type AgendaLine, type Entry } from "./work.ts";

/** The calendar is published this far ahead (Upcoming.gs UPCOMING_AHEAD_DAYS). */
export const DAYS_AHEAD = 7;

export interface Dated { id: string; what: string; code: string; amount: number | null }
export interface DayAhead { date: string; visits: AgendaLine[]; dated: Dated[] }

/** What one of your own open items has coming due, if anything. */
function dueOn(e: Entry): (Dated & { date: string }) | null {
  const id = e.id;
  switch (e.kind) {
    case "owed": return { id, date: e.invoice.due, what: `Payment due, invoice ${e.invoice.number}`, code: e.invoice.code, amount: e.invoice.amount };
    case "visit": return e.state === "month" ? { id, date: (e.row.readyAt || e.row.end).slice(0, 10), what: "Monthly invoice to send", code: e.row.code, amount: null } : null;
    case "deadline": return { id, date: e.deadline.due, what: e.deadline.title, code: "", amount: null };
    case "leg": return { id, date: e.leg.clearBy, what: `${legLabel(e.leg)} to clear`, code: "", amount: e.leg.expected };
    default: return null;
  }
}

/** Tomorrow and the six days after: everyone's visits, and only your own dated items (the two lanes never mix). */
export function weekAhead(rows: UpcomingRow[], entries: Entry[], who: Who, today: string): DayAhead[] {
  const due = entries.filter((e) => e.lane === who && e.part !== "closed").flatMap((e) => dueOn(e) ?? []);
  return Array.from({ length: DAYS_AHEAD }, (_, n) => {
    const date = addDays(today, n + 1);
    return { date, visits: agenda(rows, date), dated: due.filter((d) => d.date === date).map(({ date: _, ...d }) => d) };
  });
}

export interface MonthLine { month: string; visits: number; hours: number; open: number; income: number }

/** Visits made and not yet on a sent invoice: ready, drafted, or a monthly client's month so far. */
function notInvoiced(rows: UpcomingRow[], today: string): UpcomingRow[] {
  return rows.filter((r) => (r.state === "READY" || r.state === "DRAFTED" || (isMonthly(r) && r.state === "UPCOMING"))
    && r.start.slice(0, 10) <= today && !/calendar says cancel/i.test(r.note));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The months of one year up to now, newest first. Visits and hours are by the month of the visit (invoiced or not);
 * income is by the month the money arrived. */
export function monthLines(year: string, clients: ClientRow[], monthly: MonthRow[], rows: UpcomingRow[], today: string): MonthLine[] {
  const last = year < today.slice(0, 4) ? 12 : year === today.slice(0, 4) ? Number(today.slice(5, 7)) : 0;
  const pending = notInvoiced(rows, today);
  return Array.from({ length: last }, (_, n) => {
    const month = `${year}-${String(last - n).padStart(2, "0")}`;
    const billed = clients.filter((c) => c.month === month), open = pending.filter((r) => (r.invoiceDate || r.start).slice(0, 7) === month);
    const openVisits = open.reduce((a, r) => a + (r.visits ?? 1), 0);
    return {
      month,
      visits: billed.reduce((a, c) => a + c.visits, 0) + openVisits,
      hours: round2(billed.reduce((a, c) => a + c.hours, 0) + open.reduce((a, r) => a + (r.hours ?? 0), 0)),
      open: openVisits,
      income: monthly.find((m) => m.month === month)?.income ?? 0,
    };
  });
}

export const sumLines = (lines: MonthLine[]) => ({
  visits: lines.reduce((a, l) => a + l.visits, 0), hours: round2(lines.reduce((a, l) => a + l.hours, 0)),
  open: lines.reduce((a, l) => a + l.open, 0), income: round2(lines.reduce((a, l) => a + l.income, 0)),
});
