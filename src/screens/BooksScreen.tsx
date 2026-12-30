import { useActions } from "../components/actions.ts";
import { useLabel } from "../components/NamesContext.tsx";
import { WorkPage } from "../components/Parts.tsx";
import { Head } from "../components/ui.tsx";
import type { Model } from "../lib/model.ts";
import { filterTransactions, money, NO_FILTER, rejection, txCategories, txMonths, type Tx, type TxFilter } from "../lib/parse.ts";
import { bankWords, longDay, monthWords, stop } from "../lib/say.ts";
import { md } from "../lib/upcoming.ts";
import type { Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

const LIMIT = 200;

function Line({ tx }: { tx: Tx }) {
  const label = useLabel(), a = useActions(), w = bankWords(tx, a.latest, a.accountNames), bad = rejection(tx, a.latest);
  const cls = "t-small" + (w.todo ? " todo" : "");
  return (
    <button type="button" className="tx" onClick={() => a.ask({ k: "book", tx })}>
      <span className="deskonly t-small">{md(tx.date)}</span>
      <span className="desc">{label(tx.description) || "(no description)"}</span>
      <span className="deskonly t-small">{tx.account}</span>
      <span className={"deskonly " + cls}>{label(w.text)}</span>
      <span className="r nowrap">{money(tx.amount)}</span>
      <span className={"menuonly " + cls}>{label(w.text)}</span>
      <span className="menuonly t-small r">{tx.account}</span>
      {bad && <span className="t-small late bad">The last change was not applied: {stop(bad)}</span>}
    </button>
  );
}

/** The ledger: every line, whoever is signed in. Any line opens to be booked or re-booked. */
function EveryLine({ m, filter, setFilter, active }: { m: Model; filter: TxFilter; setFilter: (f: TxFilter) => void; active: boolean }) {
  const label = useLabel(), { year } = useActions();
  const rows = filterTransactions(m.txs, filter, m.latest, label), shown = rows.slice(0, LIMIT);
  const set = (p: Partial<TxFilter>) => setFilter({ ...filter, ...p });
  const days: { date: string; rows: Tx[] }[] = [];
  for (const t of shown) { const d = days[days.length - 1]; if (d?.date === t.date) d.rows.push(t); else days.push({ date: t.date, rows: [t] }); }
  return (
    <section id="closed" className="everyline">
      <div className="find">
        <h2 className="t-section">Every line <span className="quiet">{rows.length}</span></h2>
        <div className="filters">
          <input className="search" type="search" placeholder="Search description, category, amount" value={filter.query} onChange={(e) => set({ query: e.target.value })} aria-label="Search transactions" />
          <div className="picks">
            <select value={filter.account} onChange={(e) => set({ account: e.target.value })} aria-label="Account">
              <option value="">All accounts</option><option value="Checking">Checking</option><option value="Card">Card</option>
            </select>
            <select value={filter.month} onChange={(e) => set({ month: e.target.value })} aria-label="Month">
              <option value="">All months</option>
              {txMonths(m.txs).map((x) => <option key={x} value={x}>{monthWords(x, year)}</option>)}
            </select>
            <select value={filter.code} onChange={(e) => set({ code: e.target.value })} aria-label="Category">
              <option value="">All categories</option>
              {txCategories(m.txs).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            <label><input type="checkbox" checked={filter.reviewOnly} onChange={(e) => set({ reviewOnly: e.target.checked })} /> Needs booking</label>
          </div>
        </div>
        {active && <div className="tally"><span>{rows.length > 0 && `Total of these ${rows.length}: ${money(Math.round(rows.reduce((s, t) => s + t.amount, 0) * 100) / 100)}`}</span><button type="button" className="line" onClick={() => setFilter(NO_FILTER)}>Clear</button></div>}
      </div>
      <div className="txs">
        {m.txs.length === 0 && <p className="quiet">No transactions published yet.</p>}
        {m.txs.length > 0 && rows.length === 0 && <p className="quiet">Nothing matches.</p>}
        {days.map((d, n) => <div key={d.date + n} className="day"><h3 className="t-group menuonly">{longDay(d.date, year)}</h3>{d.rows.map((t) => <Line key={t.entry} tx={t} />)}</div>)}
        {rows.length > LIMIT && <p className="quiet after">Showing the newest {LIMIT}. Narrow the filters to see more.</p>}
      </div>
    </section>
  );
}

export function BooksScreen({ m, who, work, filter, setFilter }: { m: Model; who: Who; work: Work; filter: TxFilter; setFilter: (f: TxFilter) => void }) {
  const active = !!(filter.account || filter.month || filter.code || filter.reviewOnly || filter.query);
  const head = <Head title="Books" />;
  return (
    <>
      {active ? head : <WorkPage who={who} work={work} screen="tx" head={head} closed={null} />}
      <EveryLine m={m} filter={filter} setFilter={setFilter} active={active} />
    </>
  );
}
