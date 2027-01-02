import { useState } from "react";
import { useActions } from "../components/actions.ts";
import { Months, Week } from "../components/Ahead.tsx";
import { DayPlan } from "../components/DayPlan.tsx";
import { ProfitChart } from "../components/Chart.tsx";
import { useLabel } from "../components/NamesContext.tsx";
import { FixRow, NeedsList } from "../components/Needs.tsx";
import { ClosedZone, FenceBox, Index, NeedsZone, NothingNeeds, Split, WaitingZone } from "../components/Parts.tsx";
import { ClosedList, WaitingList } from "../components/Rest.tsx";
import type { Screen } from "../components/Shell.tsx";
import { PeriodTabs, Sum, TextTabs } from "../components/ui.tsx";
import { dayLabel, nextDeadline } from "../lib/deadlines.ts";
import type { Model } from "../lib/model.ts";
import { invoiceStats, money, payrollSwingNote, periodWindow, profitPoints, totals, wagesTotal, type Period } from "../lib/parse.ts";
import { blockerWords, clockWords, longDay, monthWords, plural, shortDay, stop, timeOf } from "../lib/say.ts";
import { dayShort, isMonthly, md, type UpcomingRow } from "../lib/upcoming.ts";
import { agenda, booksSoon, fenceLines, leadOf, otherLane, view, type Entry, type Work } from "../lib/work.ts";
import { dayTotal, planDay, totalWords, type Plan } from "../lib/week.ts";
import type { Who } from "../lib/who.ts";

/** What comes next when nothing needs you: Julie's next visit, Wade's next deadline. */
function Next({ m, who, rows }: { m: Model; who: Who; rows: UpcomingRow[] }) {
  const label = useLabel(), { today } = useActions();
  if (who === "Wade") {
    const d = nextDeadline(m.deadlines);
    return d && d.daysLeft !== null ? <>Next is {d.title}, {dayLabel(d.due)}.</> : <>Nothing is due.</>;
  }
  const r = rows.filter((x) => (x.state === "UPCOMING" || x.state === "WAVE") && !isMonthly(x) && x.start.slice(0, 10) >= today).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!r) return <>No visit is on the calendar for the next 7 days.</>;
  return <>Next is {label(r.code)}, {r.start.slice(0, 10) === today ? "today" : dayShort(r.start)} at {clockWords(r.start)}.{r.state === "UPCOMING" && r.billing === "per_visit" && " The invoice drafts itself when the visit ends."}</>;
}

function Numbers({ m, go }: { m: Model; go: (s: Screen) => void }) {
  const [period, setPeriod] = useState<Period>("1M");
  const s = m.summary, asOf = s.asOf || m.today, year = asOf.slice(0, 4);
  const win = periodWindow(m.monthly, asOf, period), t = totals(win.rows), swing = payrollSwingNote(win.rows, period);
  const inv = invoiceStats(m.invoices, m.today), blocked = s.closeBlockers.length;
  return (
    <section className="numbers" id="numbers">
      <h2 className="t-section">The numbers</h2>
      <div className="cols">
        <div>
          <PeriodTabs value={period} onChange={setPeriod} />
          {win.empty ? <p className="t-name none">{period === "1M" ? "Nothing booked yet this month" : "No data for this period"}</p> : (
            <>
              <div className={"figure" + (t.beforeOwnerPay < 0 ? " late" : "")}>{money(t.beforeOwnerPay)}</div>
              <p className="quiet tight">Earnings before owner pay, {period === "1M" ? "this month so far" : win.label}, cash basis, with payroll and other taxes taken out.</p>
              <p className="t-small quiet tight">Accounting profit after owner pay: {money(t.net)} (net wages {money(t.netWages)}, 401k match {money(t.k401)}).</p>
              {swing && <p className="t-small quiet tight">{swing}</p>}
            </>
          )}
          <ProfitChart points={profitPoints(m.monthly, asOf, period)} title="Monthly earnings before owner pay" />
        </div>
        <div>
          <div className="ledger">
            <Sum label="Cash" value={money(s.cash)} /><Sum label="Owed to us, per the books" value={money(s.ar)} /><Sum label="Card owed" value={money(s.cardOwed)} />
            <Sum label={`Mileage owed${s.mileageDue ? `, pay by ${/^\d{4}-/.test(s.mileageDue) ? md(s.mileageDue) : s.mileageDue}` : ""}`} value={money(s.mileageOwed)} />
            <Sum label="Payroll still owed" value={money(s.payrollLiab)} /><Sum label="Paid to us, last 30 days" value={money(inv.paid30Total)} />
          </div>
          <details className="wages"><summary className="line">Wages paid, year to date: {money(wagesTotal(s))}</summary>
            <div className="ledger">
              <Sum label="Gross wages" value={money(s.wagesGrossYtd)} /><Sum label="Employer taxes" value={money(s.payrollTaxesYtd)} /><Sum label="401k match" value={money(s.matchYtd)} />
              <Sum label="Owner pay: net wages" value={money(s.netWagesYtd)} /><Sum label="Owner pay: 401k" value={money(s.k401Ytd)} />
            </div>
          </details>
          <p className="t-small quiet after">{s.lastClosedMonth ? `Books closed through ${monthWords(s.lastClosedMonth, year)}.` : "No month is closed yet."} {blocked ? `${plural(blocked, "blocker")}: ${s.closeBlockers.map((b) => blockerWords(b, year)).join("; ")}.` : "Nothing blocks closing."} As of {s.asOf ? shortDay(s.asOf) : "?"}.</p>
          {s.warnings && <p className="t-small late">Books warnings: {stop(s.warnings)}</p>}
          <button type="button" className="line" onClick={() => go("reports")}>Open reports</button>
        </div>
      </div>
    </section>
  );
}

type Tab = "today" | "week" | "months";
const TABS = [["today", "Today"], ["week", "Week ahead"], ["months", "Months"]] as const;

function BooksSoon({ items, go }: { items: Entry[]; go: (s: Screen) => void }) {
  if (!items.length) return null;
  const label = (e: Entry) => {
    if (e.kind === "run") return `Payroll run ${e.run.ref}`;
    if (e.kind === "leg") return e.leg.label;
    if (e.kind === "kit") return `${e.kit.title}, ${e.kit.period}`;
    if (e.kind === "deadline") return e.deadline.title;
    return "";
  };
  return (
    <section className="zone waiting" aria-label="Books">
      <h2 className="t-group"><span>Books</span><span className="quiet">{items.length}</span></h2>
      <ul className="wait">
        {items.map((e) => (
          <li key={e.id}>
            <button type="button" className="wrow" onClick={() => go(e.kind === "run" || e.kind === "leg" ? "payroll" : e.kind === "kit" ? "kits" : "tx")}>
              <span>{label(e)}</span>
              <span className={"t-small end" + (e.late ? " late" : "")}>{e.late ? "Late" : "Due soon"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TodayScreen({ m, who, work, rows, plan }: { m: Model; who: Who; work: Work; rows: UpcomingRow[] | null; plan: Plan | null }) {
  const label = useLabel(), a = useActions();
  const [tab, setTab] = useState<Tab>("today");
  const year = (m.summary.asOf || a.today).slice(0, 4);
  const earned = totals(periodWindow(m.monthly, m.summary.asOf || a.today, "YTD").rows).income;
  const day = planDay(plan, a.today), driving = day ? totalWords(dayTotal(day)) : "";
  const visits = agenda(rows ?? [], a.today), mine = view(work, who, "today"), theirs = view(work, otherLane(who), "today"), lines = fenceLines(theirs);
  const head = (
    <>
      <div className="head">
        <h1 className="t-day">{longDay(a.today)}</h1>
        {m.monthly.length > 0 && (tab === "months" ? <p className="earned quiet">{money(earned)} received in {year}</p>
          : <button type="button" className="line earned" onClick={() => setTab("months")}>{money(earned)} received in {year}</button>)}
        <TextTabs label="Show" value={tab} onChange={setTab} options={TABS} />
      </div>
      {tab === "today" && rows === null && !day && <div className="head"><p className="late">Today's visits could not load. Tap Refresh.</p></div>}
      {tab === "today" && day && day.stops.length > 0 && <div className="today-plan">{driving && <p className="t-small quiet">{driving}</p>}<DayPlan day={day} label="Visits today" /></div>}
      {tab === "today" && !day && visits.length > 0 && (
        <ul className="agenda" aria-label="Visits today">{visits.map((v, n) => <li key={n}><span>{timeOf(v.time)}</span><span>{v.codes.map(label).join(", ")}</span></li>)}</ul>
      )}
    </>
  );
  if (!m.summary.present && m.txs.length === 0 && m.invoices.length === 0 && !work.entries.length) {
    return <>{head}<div className="head"><p>The books have not been published to the app yet. Check back after the next publish.</p></div></>;
  }
  if (tab !== "today") {
    return (
      <div className="solo">
        {head}
        <div className="zone ahead">{tab === "week" ? <Week rows={rows} plan={plan} work={work} who={who} /> : <Months clients={m.clients} monthly={m.monthly} rows={rows} />}</div>
      </div>
    );
  }
  return (
    <>
      <Split
        left={<>{head}<Index v={mine} />
          <NeedsZone n={mine.needs.length} said>
            {!mine.needs.length && !mine.failures.length ? <NothingNeeds who={who} next={<Next m={m} who={who} rows={rows ?? []} />} /> : <NeedsList v={mine} lead={leadOf(mine)} screen="today" />}
            {lines.length > 0 && (
              <FenceBox who={theirs.who}>
                <ul className="wait">{lines.map((l) => {
                  const row = <><span>{l.text}</span><span className="quiet">{l.entries.length || ""}</span></>;
                  return (
                    <li key={l.key}>
                      {l.entries.length > 0 && (l.screen
                        ? <button type="button" className="wrow" onClick={() => a.go(l.screen as Screen, l.key)}>{row}</button>
                        : <details><summary><div className="wrow">{row}</div></summary><ul className="within">{l.entries.map((e) => <FixRow key={e.id} e={e} />)}</ul></details>)}
                      {l.failure && <p className="late failed">{l.failure}</p>}
                    </li>
                  );
                })}</ul>
              </FenceBox>
            )}
          </NeedsZone></>}
        right={<>
          <WaitingZone n={mine.waiting.length} late={mine.late}><WaitingList list={mine.waiting} screen="today" failures={mine.failures} /></WaitingZone>
          {mine.closed.length > 0 && <ClosedZone n={mine.closed.length}><ClosedList list={mine.closed} screen="today" /></ClosedZone>}
        </>} />
      <Numbers m={m} go={a.go} />
      <BooksSoon items={booksSoon(work, a.today)} go={a.go} />
    </>
  );
}
