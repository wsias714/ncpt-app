import { useState } from "react";
import { BarChart, LineChart } from "../components/Chart.tsx";
import { useLabel } from "../components/NamesContext.tsx";
import { Head, Sum, TextTabs } from "../components/ui.tsx";
import { useActions } from "../components/actions.ts";
import { SHEET_ID } from "../lib/sheets.ts";
import { byClient, byMonth, byYear, clientYears, inRange, summarize, visitsText } from "../lib/clients.ts";
import type { Model } from "../lib/model.ts";
import { money } from "../lib/parse.ts";
import { shortMonth } from "../lib/say.ts";

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function ClientsScreen({ m }: { m: Model }) {
  const label = useLabel();
  const [range, setRange] = useState("ALL");
  const a = useActions();
  const manage = (
    <p className="acts">
      <button type="button" className="line" onClick={() => a.ask({ k: "newClient" })}>New client</button>
      <a className="line" href={`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`} target="_blank" rel="noreferrer">Open the client sheet</a>
    </p>
  );
  if (m.clients.length === 0) return <Head title="Clients">{manage}<p>Client history has not been published yet.</p></Head>;
  const asOf = m.summary.asOf || m.today;
  const rows = inRange(m.clients, range, asOf), t = summarize(rows), years = byYear(inRange(m.clients, "ALL", asOf)), months = byMonth(rows), list = byClient(rows, m.clients);
  const top = list[0], top3 = list.slice(0, 3).reduce((a, c) => a + c.share, 0), asc = [...years].reverse();
  const ink = "var(--ink)";
  return (
    <>
      <Head title="Clients">
        {manage}
        <TextTabs label="Range" wrap value={range} onChange={setRange} options={[["ALL", "All time"], ["12M", "Last 12 months"], ...clientYears(m.clients).map((y) => [y, y] as const)]} />
      </Head>
      <div className="page wide">
        <div className="cols">
          <div>
            <div className="ledger">
              <Sum label="Invoiced" value={money(t.revenue)} /><Sum label="Collected" value={money(t.collected)} /><Sum label="Visits" value={visitsText(t.visits)} />
              <Sum label="Per visit" value={money(t.perVisit)} /><Sum label="Clients seen" value={String(t.clients)} />
              <Sum label={`Top client's share${top ? `, top 3 together ${pct(top3)}` : ""}`} value={top ? pct(top.share) : "n/a"} />
            </div>
            <section className="group">
              <h2 className="t-group"><span>By client</span><span className="quiet">{list.length}</span></h2>
              <ul className="wait">{list.map((c) => (
                <li key={c.code}><div className="wrow">
                  <span>{label(c.code)}</span><span className="nowrap">{money(c.revenue)}</span>
                  <span className="t-small">{c.first === c.last ? shortMonth(c.first) : `${shortMonth(c.first)} to ${shortMonth(c.last)}`}</span>
                  <span className="t-small end">{visitsText(c.visits)} {c.visits === 1 ? "visit" : "visits"}, {pct(c.share)}</span>
                </div></li>
              ))}</ul>
            </section>
            <p className="t-small quiet after">Invoiced is by invoice date, from every invoice since 2019. A visit is a treatment, evaluation or wellness line; an invoice of procedure lines counts as one.</p>
          </div>
          <section>
            <h2 className="t-group">By year</h2>
            <ul className="wait">{years.map((y) => (
              <li key={y.year}><div className="wrow">
                <span>{y.year}</span><span className="nowrap">{money(y.revenue)}</span>
                <span className="t-small wide">{visitsText(y.visits)} visits, {y.clients} {y.clients === 1 ? "client" : "clients"} ({y.newClients} new), {money(y.perVisit)} a visit</span>
              </div></li>
            ))}</ul>
          </section>
        </div>
        <div className="charts">
          <BarChart title="Invoiced by year" labels={asc.map((y) => y.year)} series={[{ name: "Invoiced", color: ink, values: asc.map((y) => y.revenue) }]} />
          <BarChart title="Visits by year" labels={asc.map((y) => y.year)} series={[{ name: "Visits", color: ink, values: asc.map((y) => y.visits) }]} fmt={visitsText} />
          <BarChart title="Invoiced by month" labels={months.map((p) => p.month)} series={[{ name: "Invoiced", color: ink, values: months.map((p) => p.revenue) }]} />
          <BarChart title="Visits by month" labels={months.map((p) => p.month)} series={[{ name: "Visits", color: ink, values: months.map((p) => p.visits) }]} fmt={visitsText} />
          <LineChart title="Clients seen by month" labels={months.map((p) => p.month)} series={[{ name: "Clients", color: ink, values: months.map((p) => p.clients) }]} fmt={String} />
        </div>
      </div>
    </>
  );
}
