// Today's other two views: the week ahead, and the year by month. Information only: nothing here is counted or tapped off.
import { useState } from "react";
import { monthLines, sumLines, weekAhead } from "../lib/ahead.ts";
import type { ClientRow } from "../lib/clients.ts";
import { dayLabel } from "../lib/deadlines.ts";
import { money, type MonthRow } from "../lib/parse.ts";
import { clockWords, plural } from "../lib/say.ts";
import { monthName, type UpcomingRow } from "../lib/upcoming.ts";
import type { Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";
import { dayTotal, planDay, totalWords, type Plan } from "../lib/week.ts";
import { useActions } from "./actions.ts";
import { DayPlan } from "./DayPlan.tsx";
import { useLabel } from "./NamesContext.tsx";
import { TextTabs } from "./ui.tsx";

export function Week({ rows, plan, work, who }: { rows: UpcomingRow[] | null; plan: Plan | null; work: Work; who: Who }) {
  const label = useLabel(), { today } = useActions();
  // The planner covers a day when the script has published that far; otherwise the plain list of visits stands in.
  const days = weekAhead(rows ?? [], work.entries, who, today).map((d) => ({ ...d, plan: planDay(plan, d.date) }));
  const planned = days.some((d) => d.plan);
  const visits = days.reduce((a, d) => a + (d.plan ? dayTotal(d.plan).stops : d.visits.length), 0);
  const totals = days.flatMap((d) => (d.plan ? [dayTotal(d.plan)] : []));
  const week = totalWords({ stops: visits, miles: Math.round(totals.reduce((a, t) => a + t.miles, 0) * 10) / 10,
    minutes: totals.reduce((a, t) => a + t.minutes, 0), whole: totals.every((t) => t.whole) });
  return (
    <section className="week" aria-label="Week ahead">
      {rows === null && !planned ? <p className="late">Visits could not load. Tap Refresh.</p> : <p className="quiet">{plural(visits, "visit")} in the next 7 days{week && `, ${week}`}</p>}
      {days.map((d) => (
        <div key={d.date} className="day">
          <h3 className="t-group">{dayLabel(d.date)}</h3>
          {d.plan ? (d.plan.stops.length > 0
              ? <>{totalWords(dayTotal(d.plan)) && <p className="t-small quiet">{totalWords(dayTotal(d.plan))}</p>}<DayPlan day={d.plan} label={dayLabel(d.date)} /></>
              : <p className="t-small quiet">No visits</p>)
            : d.visits.length > 0
              ? <ul className="agenda">{d.visits.map((v, n) => <li key={n}><span>{clockWords(v.time)}</span><span>{v.codes.map(label).join(", ")}</span></li>)}</ul>
              : rows !== null && <p className="t-small quiet">No visits</p>}
          {d.dated.length > 0 && (
            <ul className="due">{d.dated.map((x) => (
              <li key={x.id}><span>{x.what}{x.code && `, ${label(x.code)}`}</span><span className="nowrap">{x.amount === null ? "" : money(x.amount)}</span></li>
            ))}</ul>
          )}
        </div>
      ))}
      <p className="t-small quiet after">{planned ? "From the calendar, updated hourly. Drive times are typical ones, without live traffic." : "From the calendar, updated hourly. Only visits linked to a client show."}</p>
    </section>
  );
}

const hoursText = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function Months({ clients, monthly, rows }: { clients: ClientRow[]; monthly: MonthRow[]; rows: UpcomingRow[] | null }) {
  const { today } = useActions();
  const now = today.slice(0, 4), before = String(Number(now) - 1);
  const [year, setYear] = useState(now);
  const lines = monthLines(year, clients, monthly, rows ?? [], today), t = sumLines(lines);
  return (
    <section className="months" aria-label="By month">
      {clients.some((c) => c.month.startsWith(before)) && <TextTabs label="Year" value={year} onChange={setYear} options={[[now, now], [before, before]]} />}
      {!clients.length ? <p className="quiet">No visit history has been published yet.</p> : (
        <>
          {rows === null && <p className="late">Visits not invoiced yet could not load. Tap Refresh.</p>}
          <dl className="totals">
            <div><dt>Visits</dt><dd>{t.visits}</dd></div>
            <div><dt>Hours</dt><dd>{hoursText(t.hours)}</dd></div>
            <div><dt>Received</dt><dd>{money(t.income)}</dd></div>
          </dl>
          <table>
            <thead><tr><th scope="col">Month</th><th scope="col">Visits</th><th scope="col">Hours</th><th scope="col">Received</th></tr></thead>
            <tbody>{lines.map((l) => (
              <tr key={l.month}>
                <th scope="row">{monthName(l.month)}{l.open > 0 && <small>{l.open} not invoiced yet</small>}</th>
                <td>{l.visits}</td><td>{hoursText(l.hours)}</td><td>{money(l.income)}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="t-small quiet after">Visits and hours count in the month of the visit. Money counts in the month it reached the bank.</p>
        </>
      )}
    </section>
  );
}
