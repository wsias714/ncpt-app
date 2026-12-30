import { useState, type ReactNode } from "react";
import { BarChart, LineChart } from "../components/Chart.tsx";
import { Head, PeriodTabs, Sum, TextTabs } from "../components/ui.tsx";
import type { Model } from "../lib/model.ts";
import {
  beforeOwnerPay, compareYears, money, monthlyYears, ownerPayInMonths, PERIOD_LABEL, TREND_RANGES, trendMonths,
  hasTransactionsForCode, periodWindow, type Period, type TrendRange,
} from "../lib/parse.ts";
import { blockerWords, monthWords, shortDay, shortMonth, stop } from "../lib/say.ts";

type Seg = "is" | "bs" | "trends" | "yoy";
interface Props { m: Model; filterByCode: (code: string) => void; openInvoices: () => void }

const currentYear = (m: Model) => m.summary.asOf.slice(0, 4) || m.today.slice(0, 4);
// The statements' own year: in the first days of January they still hold last year until the next full publish.
const statementCurrent = (m: Model) => m.statementsYear || currentYear(m);
// That year first, then the past years that were published.
const statementYears = (m: Model, past: Record<string, unknown>) => [statementCurrent(m), ...Object.keys(past).filter((y) => y !== statementCurrent(m)).sort().reverse()];

function YearSelect({ years, value, onChange }: { years: string[]; value: string; onChange: (y: string) => void }) {
  if (years.length < 2) return null;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Year">
      {years.map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
  );
}

/** The statement, with its controls and Books health in a right column on a desktop. */
const Layout = ({ m, controls, children, wide }: { m: Model; controls: ReactNode; children: ReactNode; wide?: boolean }) => (
  <div className={"report" + (wide ? " broad" : "")}><div className="controls">{controls}</div><div className="statement">{children}</div><Health m={m} /></div>
);

function Health({ m }: { m: Model }) {
  const s = m.summary, year = currentYear(m);
  return (
    <div className="health">
      <h2 className="t-group">Books health</h2>
      <p className="quiet">{s.lastClosedMonth ? `Closed through ${monthWords(s.lastClosedMonth, year)}.` : "No month is closed yet."}{s.closeBlockers.length === 0 && " Nothing blocks closing."}</p>
      {s.closeBlockers.map((b) => <p key={b} className="late">{stop(blockerWords(b, year))}</p>)}
      {s.warnings && <p className="late">Books warnings: {stop(s.warnings)}</p>}
    </div>
  );
}

const unpublished = (what: string) => <p className="quiet">{what} has not been published yet.</p>;

function Statement({ m, filterByCode, openInvoices }: Props) {
  const cur = statementCurrent(m);
  const [year, setYear] = useState(cur);
  const [basis, setBasis] = useState<"cash" | "accrual">("cash");
  const [period, setPeriod] = useState<Period>("YTD");
  const [pick, setPick] = useState<string>(""); // a single month index, or "" to use the period
  const past = year !== cur;
  const p = past ? m.pnlHistory[year] ?? m.pnl : m.pnl;
  if (p.sections.length === 0) return <Layout m={m} controls={null}>{unpublished("The income statement")}</Layout>;
  const L = p.months.length;
  // Columns summed: single months for 1M/3M/6M or a picked month, else the year-to-date column.
  const accrual = basis === "accrual";
  const ytdCol = L + (accrual ? 1 : 0);
  // Same rule as the rest of the app: 3M/6M/12M are the last N COMPLETE months (the current year's last column is the
  // open month); 1M is that open month so far. A past year is all complete.
  const done = past ? L : Math.max(0, L - 1);
  const n = period === "1M" || period === "YTD" ? 1 : Math.min(Number(period.slice(0, -1)), done);
  const monthCols = accrual ? [] : pick !== "" ? [Math.min(Number(pick), L - 1)] : period === "YTD" ? []
    : period === "1M" ? [L - 1] : Array.from({ length: n }, (_, i) => done - n + i);
  const wholeYear = accrual || (period === "YTD" && pick === "");
  const cols = wholeYear ? [ytdCol] : monthCols; // no full months yet: nothing to sum
  const at = (v: number[]) => cols.reduce((a, c) => a + (v[c] ?? 0), 0);
  const ownerPay = ownerPayInMonths(m.monthly, year, wholeYear ? undefined : monthCols.map((c) => c + 1));
  const whole = past ? `Full year ${year}` : "Year to date";
  const title = accrual ? whole : pick !== "" ? `${p.months[Number(pick)]} ${year}` : period === "YTD" ? whole
    : period === "1M" ? (past ? `${p.months[L - 1]} ${year}` : PERIOD_LABEL[period])
    : monthCols.length === 0 ? "No full months yet"
    : `${p.months[monthCols[0]]} to ${p.months[monthCols[monthCols.length - 1]]} ${year} (${monthCols.length} full months)`;
  const years = statementYears(m, m.pnlHistory);
  const line = (r: { code: string; name: string; values: number[] }) => {
    // Income is posted from invoices, so no bank line carries its code: the invoices are the detail.
    const open = hasTransactionsForCode(m.txs, r.code) ? () => filterByCode(r.code) : r.code.startsWith("4") ? openInvoices : null;
    return open ? <button key={r.code} type="button" className="ledgerline" onClick={open}><span>{r.name}</span><span className="nowrap">{money(at(r.values))}</span></button>
      : <Sum key={r.code} label={r.name} value={money(at(r.values))} />;
  };
  const net = at(p.net);
  return (
    <Layout m={m} controls={<>
      <div className="picks">
        <YearSelect years={years} value={year} onChange={(y) => { setYear(y); setPick(""); }} />
        <select value={pick} onChange={(e) => setPick(e.target.value)} disabled={accrual} aria-label="Single month">
          <option value="">Pick a month</option>
          {p.months.map((mo, i) => <option key={mo + i} value={String(i)}>{mo}</option>)}
        </select>
      </div>
      <PeriodTabs value={period} onChange={(x) => { setPeriod(x); setPick(""); }} />
      <TextTabs label="Basis" value={basis} onChange={setBasis} options={[["cash", "Cash"], ["accrual", "Accrual"]]} />
      {accrual && <p className="t-small quiet">Accrual is available for the {past ? "full year" : "year to date"} only.</p>}
    </>}>
      <h2 className="t-section">{title}</h2>
      {p.sections.map((s) => (
        <div key={s.title} className="ledger">
          <h3 className="t-group">{s.title}</h3>
          {s.rows.filter((r) => at(r.values) !== 0).map(line)}
          <Sum label={`Total ${s.title.toLowerCase()}`} value={money(at(s.total))} cls="sum" />
        </div>
      ))}
      <div className="ledger grandset">
        <Sum label={`Net income, ${basis}`} value={money(net)} cls="grand" late={net < 0} />
        <Sum label="Owner pay added back, net wages + 401k" value={money(ownerPay)} />
        <Sum label="Net income before owner pay" value={money(beforeOwnerPay(net, ownerPay))} cls="grand" />
      </div>
      <p className="t-small quiet after">Tap an account to see its transactions; income opens Invoices.{past ? " Years before 2026 come from Wave's books." : ""}</p>
    </Layout>
  );
}

function Balance({ m }: { m: Model }) {
  const cur = statementCurrent(m);
  const [year, setYear] = useState(cur);
  const [idx, setIdx] = useState(-1);
  const b = year !== cur ? m.bsHistory[year] ?? m.bs : m.bs;
  const years = statementYears(m, m.bsHistory);
  if (b.sections.length === 0) return <Layout m={m} controls={null}>{unpublished("The balance sheet")}</Layout>;
  const i = idx < 0 ? b.ends.length - 1 : Math.min(idx, b.ends.length - 1);
  const day = (e: string) => (/^\d{4}-/.test(e) ? `${shortDay(e)}, ${e.slice(0, 4)}` : e);
  return (
    <Layout m={m} controls={
      <div className="picks">
        <YearSelect years={years} value={year} onChange={(y) => { setYear(y); setIdx(-1); }} />
        <select value={i} onChange={(e) => setIdx(Number(e.target.value))} aria-label="As of month end">
          {b.ends.map((e, k) => <option key={e + k} value={k}>{day(e)}</option>)}
        </select>
      </div>}>
      <h2 className="t-section">As of {day(b.ends[i] ?? "")}</h2>
      {b.sections.map((s) => (
        <div key={s.title} className="ledger">
          <h3 className="t-group">{s.title}</h3>
          {s.rows.filter((r) => r.values[i] !== 0).map((r) => <Sum key={r.code + r.name} label={r.name} value={money(r.values[i])} />)}
          {s.total.length > 0 && <Sum label={`Total ${s.title.toLowerCase()}`} value={money(s.total[i] ?? 0)} cls="sum" />}
        </div>
      ))}
    </Layout>
  );
}

function Trends({ m }: { m: Model }) {
  const [range, setRange] = useState<TrendRange>("12M");
  if (m.monthly.length === 0) return <Layout m={m} controls={null}>{unpublished("Monthly history")}</Layout>;
  const asOf = m.summary.asOf || m.today;
  const picked = trendMonths(m.monthly, asOf, range);
  const rows = picked.length >= 2 ? picked : m.monthly.filter((r) => r.month <= asOf.slice(0, 7)).slice(-2); // a chart needs two months
  const win = range === "ALL" ? null : periodWindow(m.monthly, asOf, range);
  const labels = rows.map((r) => r.month);
  const ink = "var(--ink)", sea = "var(--sea)";
  return (
    <Layout m={m} wide controls={<PeriodTabs value={range} onChange={setRange} options={TREND_RANGES} />}>
      <h2 className="t-section">{win ? win.label : "Every full month published"}</h2>
      {picked.length < 2 && <p className="t-small quiet tight">Showing the last two months, so there is something to draw.</p>}
      <div className="charts">
        <BarChart title="Income and expense by month" labels={labels} series={[{ name: "Income", color: ink, values: rows.map((r) => r.income) }, { name: "Expense", color: sea, values: rows.map((r) => r.expense) }]} />
        <BarChart title="Earnings before owner pay by month, cash" labels={labels} series={[{ name: "Before owner pay", color: ink, values: rows.map((r) => beforeOwnerPay(r.netCash, r.netWages + r.k401) ?? 0) }]} />
        <BarChart title="Accounting profit by month, cash" labels={labels} series={[{ name: "Net cash", color: ink, values: rows.map((r) => r.netCash) }]} />
        <LineChart title="Cash and owed to us at month end" labels={labels} series={[{ name: "Cash", color: ink, values: rows.map((r) => r.cashEnd) }, { name: "Owed to us", color: sea, values: rows.map((r) => r.arEnd) }]} />
      </div>
    </Layout>
  );
}

function YearOverYear({ m }: { m: Model }) {
  const cur = currentYear(m);
  const all = monthlyYears(m.monthly);
  const years = all.slice(0, -1); // the oldest year has nothing to compare against
  const [picked, setPicked] = useState(years.includes(cur) ? cur : years[0] ?? cur);
  const [period, setPeriod] = useState<Period>("YTD");
  const y = picked;
  const c = compareYears(m.monthly, y === cur ? m.summary.asOf || m.today : `${y}-12-31`, period, { asOfComplete: y !== cur });
  const prior = String(Number(y) - 1);
  const lines: [string, number, number][] = [
    ["Income", c.current.income, c.prior.income],
    ["Expenses", c.current.expense, c.prior.expense],
    ["Net profit (cash)", c.current.net, c.prior.net],
    ["Owner pay (net wages + 401k)", c.current.ownerPay, c.prior.ownerPay],
    ["Profit before owner pay", c.current.beforeOwnerPay, c.prior.beforeOwnerPay],
  ];
  const span = (l: string) => l.split(" to ").map(shortMonth).join(" to ");
  return (
    <Layout m={m} controls={<><div className="picks"><YearSelect years={years} value={y} onChange={setPicked} /></div><PeriodTabs value={period} onChange={setPeriod} /></>}>
      <h2 className="t-section">{y} against {prior}</h2>
      <p className="quiet tight">{c.current.months === 0 ? PERIOD_LABEL[period] : `${span(c.currentLabel)}, against ${span(c.priorLabel)}`}.</p>
      {c.current.months === 0 ? <p className="quiet after">Nothing booked yet for this period.</p>
        : c.priorMonths === 0 ? <p className="quiet after">No {prior} data for these months.</p> : (
          <>
            {c.priorMonths < c.current.months && <p className="t-small quiet tight">Only {c.priorMonths} of {c.current.months} {prior} months have data.</p>}
            <table className="yoy">
              <thead><tr><td /><th scope="col">{y}</th><th scope="col">{prior}</th><th scope="col">Change</th></tr></thead>
              <tbody>{lines.map(([name, a, b]) => <tr key={name}><th scope="row">{name}</th><td>{money(a)}</td><td>{money(b)}</td><td>{money(Math.round((a - b) * 100) / 100)}</td></tr>)}</tbody>
            </table>
            <p className="t-small quiet after">2024 and 2025 come from Wave's books, checked against the filed returns.</p>
          </>
        )}
    </Layout>
  );
}

export function ReportsScreen(p: Props) {
  const [seg, setSeg] = useState<Seg>("is");
  return (
    <>
      <Head title="Reports"><TextTabs label="Report" wrap value={seg} onChange={setSeg} options={[["is", "Income statement"], ["bs", "Balance sheet"], ["trends", "Trends"], ["yoy", "Year over year"]]} /></Head>
      {seg === "is" && <Statement {...p} />}
      {seg === "bs" && <Balance m={p.m} />}
      {seg === "trends" && <Trends m={p.m} />}
      {seg === "yoy" && <YearOverYear m={p.m} />}
    </>
  );
}
