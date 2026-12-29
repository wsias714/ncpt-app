import { useState } from "react";
import { ProfitChart } from "../components/Chart.tsx";
import { PeriodToggle } from "../components/PeriodToggle.tsx";
import { TxRow } from "../components/TxRow.tsx";
import { band, dayLabel, daysLabel, nextDeadline } from "../lib/deadlines.ts";
import type { Model } from "../lib/model.ts";
import { onboardingLine, type OnboardingRow } from "../lib/onboarding.ts";
import { useLabel } from "../components/NamesContext.tsx";
import { VisitNotes } from "../components/VisitNotes.tsx";
import { todoList, type UpcomingRow } from "../lib/upcoming.ts";
import { invoiceStats, money, needsBooking, payrollSwingNote, periodWindow, profitPoints, recentTransactions, totals, wagesTotal, type Period, type Tx } from "../lib/parse.ts";

interface Props { m: Model; openTx: (t: Tx) => void; goUnpaid: () => void; goTransactions: (reviewOnly: boolean) => void; goReports: () => void; goDeadlines: () => void; goPayroll: () => void; matchCount?: number; onboarding?: OnboardingRow[]; visits?: UpcomingRow[] | null; upToday?: string; goInvoices?: () => void }

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={"value" + (warn ? " warn" : "")}>{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

// The first thing on the screen: today's visits with their note check, and how many invoices are waiting on a tap.
function VisitsToday({ rows, today, goInvoices }: { rows: UpcomingRow[]; today: string; goInvoices?: () => void }) {
  const seen = new Map(rows.flatMap((r) => r.visitNotes).filter((v) => v.date === today).map((v) => [v.code, v]));
  const ready = todoList(rows, today).readyCount;
  if (!seen.size && !ready) return null;
  return (
    <div className="card" aria-label="Visits today">
      <div className="label">Visits today</div>
      {seen.size ? <VisitNotes notes={[...seen.values()]} code="" monthly={false} quiet /> : <div className="sub">None on the calendar.</div>}
      {ready > 0 && goInvoices && <button className="btn sm" onClick={goInvoices}>{ready} ready to bill</button>}
    </div>
  );
}

const APPROVAL_WORD = { approved: "approved", stale: "approval stale", none: "not approved", revoked: "revoked" } as const;
const APPROVAL_CLASS = { approved: "done", stale: "month", none: "blocked", revoked: "overdue" } as const;

export function TodayScreen({ m, openTx, goUnpaid, goTransactions, goReports, goDeadlines, goPayroll, matchCount = 0, onboarding = [], visits, upToday = "", goInvoices }: Props) {
  const label = useLabel();
  const s = m.summary;
  const [period, setPeriod] = useState<Period>("1M");
  const asOf = s.asOf || m.today;
  const win = periodWindow(m.monthly, asOf, period);
  const t = totals(win.rows);
  const swing = payrollSwingNote(win.rows, period);
  const inv = invoiceStats(m.invoices, m.today);
  const wages = wagesTotal(s);
  const need = m.txs.filter((t) => needsBooking(t, m.latest));
  const recent = recentTransactions(m.txs, m.today);
  const points = profitPoints(m.monthly, asOf, period);
  const next = nextDeadline(m.deadlines);
  const needCount = s.needsBooking ?? need.length;

  if (!s.present && m.txs.length === 0 && m.invoices.length === 0) {
    return (
      <section>
        <h2>Today</h2>
        <p className="muted">The books have not been published to the app yet. Check back after the next publish.</p>
      </section>
    );
  }

  return (
    <section>
      <h2>Today <span className="muted">as of {s.asOf || "?"}</span></h2>

      <VisitsToday rows={visits ?? []} today={upToday} goInvoices={goInvoices} />

      <div className="card hero">
        <div className="row"><div className="label">Profit</div><PeriodToggle value={period} onChange={setPeriod} /></div>
        <div className="sub window">{win.label} (cash basis)</div>
        {win.empty ? (
          <div className="big small muted">{period === "1M" ? "Nothing booked yet this month" : "No data for this period"}</div>
        ) : (
          <>
            <div className={"big" + (t.net < 0 ? " warn" : "")}>{money(t.net)}</div>
            <div className="before">
              <div className="label">Before owner pay <span className="muted">(net wages and 401k are owner income)</span></div>
              <div className="big small">{money(t.beforeOwnerPay)}</div>
              <div className="row sub"><span>Net wages {money(t.netWages)}</span><span>401k {money(t.k401)}</span></div>
              {swing && <div className="sub">{swing}</div>}
            </div>
          </>
        )}
        <ProfitChart points={points} title="Monthly profit before and after owner pay" />
      </div>

      {onboarding.length > 0 && (
        <div className="card" aria-label="Clients to set up">
          <div className="label">Clients to set up ({onboarding.length})</div>
          <ul className="list">
            {onboarding.slice(0, 8).map((r) => <li key={r.code}>{onboardingLine(r, label)}</li>)}
          </ul>
          {onboarding.length > 8 && <div className="muted">and {onboarding.length - 8} more</div>}
          <div className="muted">Settle these in the Client Roster tab of the NCPT Books sheet.</div>
        </div>
      )}

      {matchCount > 0 && (
        <button className="matchwait" onClick={goUnpaid}>{matchCount} {matchCount === 1 ? "deposit" : "deposits"} waiting for your OK</button>
      )}

      {next && (
        <button className="card tap nextdl" onClick={goDeadlines}>
          <div className="row">
            <div className="grow">
              <div className="label">Next deadline</div>
              <div className="dtitle">{next.title}</div>
              <div className="sub">{dayLabel(next.due)}{next.method ? ` - ${next.method}` : ""}</div>
              {next.state === "blocked" && next.blocker && <div className="sub warn">Blocked: {next.blocker}</div>}
            </div>
            <span className={"dchip " + band(next.daysLeft, next.state)}>{daysLabel(next)}</span>
          </div>
        </button>
      )}

      {m.payroll && m.payroll.amounts.length > 0 && (
        <button className="card tap nextdl" onClick={goPayroll}>
          <div className="row">
            <div className="grow">
              <div className="label">Quarter payroll run</div>
              <div className="dtitle">{m.payroll.ref}</div>
              <div className="sub">{m.payroll.checks.filter((c) => c.status === "block").length > 0 ? <span className="warn">A check is blocking approval</span> : "Review the figures and approve"}</div>
            </div>
            <span className={"dchip " + APPROVAL_CLASS[m.payroll.approval]}>{APPROVAL_WORD[m.payroll.approval]}</span>
          </div>
        </button>
      )}

      <div className="card">
        <h3>Wages paid, year to date</h3>
        <div className="big small">{money(wages)}</div>
        <div className="sub">Gross {money(s.wagesGrossYtd)} - employer taxes {money(s.payrollTaxesYtd)} - 401k match {money(s.matchYtd)}</div>
        <div className="sub">Owner pay: net wages {money(s.netWagesYtd)} + 401k {money(s.k401Ytd)}</div>
        <div className="sub">Payroll still owed: {money(s.payrollLiab)}</div>
      </div>

      <div className="card">
        <h3>Invoices</h3>
        <div className="grid3">
          <button className="stat tap" onClick={goUnpaid}>
            <div className="label">Outstanding</div>
            <div className="value">{money(inv.outstandingTotal)}</div>
            <div className="sub">{inv.outstanding.length} open{inv.oldestAgeDays !== null ? `, oldest ${inv.oldestAgeDays}d` : ""}</div>
            {inv.overdue.length > 0 && <div className="sub warn">{inv.overdue.length} overdue</div>}
          </button>
          <button className="stat tap" onClick={goUnpaid}>
            <div className="label">Ready to send</div>
            <div className="value">{inv.readyToSend.length}</div>
            <div className="sub">{money(inv.readyToSendTotal)} in drafts</div>
            {inv.needsAttention.length > 0 && <div className="sub warn">{inv.needsAttention.length} need attention</div>}
          </button>
          <button className="stat tap" onClick={goUnpaid}>
            <div className="label">Paid, last 30 days</div>
            <div className="value">{money(inv.paid30Total)}</div>
            <div className="sub">{inv.paid30.length} invoices</div>
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row"><h3>Needs booking <span className="muted">{needCount}</span></h3>
          {needCount > 0 && <button className="link" onClick={() => goTransactions(true)}>See all</button>}</div>
        {need.length === 0 ? <p className="muted">Nothing waiting.</p> : (
          <ul className="list">{need.slice(0, 5).map((t) => <TxRow key={t.entry} tx={t} latest={m.latest} names={m.accountNames} onOpen={openTx} />)}</ul>
        )}
      </div>

      <div className="card">
        <h3>Last 7 days</h3>
        {recent.length === 0 ? <p className="muted">No activity.</p> : (
          <ul className="list">{recent.map((t) => <TxRow key={t.entry} tx={t} latest={m.latest} names={m.accountNames} onOpen={openTx} />)}</ul>
        )}
      </div>

      <div className="strip">
        <Stat label="Cash" value={money(s.cash)} />
        <Stat label="Card owed" value={money(s.cardOwed)} />
        <Stat label="Receivable" value={money(s.ar)} />
        <Stat label="Mileage owed" value={money(s.mileageOwed)} sub={s.mileageDue ? `pay by ${s.mileageDue}` : undefined} />
      </div>

      <div className="health sub">
        <button className="link" onClick={goReports}>Books health</button>
        Last closed month: {s.lastClosedMonth || "none yet"}.{" "}
        {s.closeBlockers.length === 0 ? "No close blockers." : <span className="warn">{s.closeBlockers.length} blocker(s): {s.closeBlockers.join("; ")}</span>}
        {s.warnings && <span className="warn"> Books warnings: {s.warnings}</span>}
      </div>
    </section>
  );
}
