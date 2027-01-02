// Invoices: flat Open list and History (paid & void) grouped by month with a client filter.
// Same for both users. On desktop the chosen invoice opens in the right pane; on phone it is its own view.
import { useMemo, useState } from "react";
import { useActions } from "../components/actions.ts";
import { InvoicePaper } from "../components/InvoicePaper.tsx";
import { useLabel } from "../components/NamesContext.tsx";
import { mailProblem, MonthNotes, NoteLinks, NoteSay } from "../components/Needs.tsx";
import { Act, Head, TextTabs, useDesktop } from "../components/ui.tsx";
import { canApprove, cardState, type OutboxItem } from "../lib/outbox.ts";
import { deliveryShort } from "../lib/invoiceDetail.ts";
import { money, type ArItem } from "../lib/parse.ts";
import { monthWords } from "../lib/say.ts";
import { addDays, dayShort, isMonthly, md, timeRange, type UpcomingRow } from "../lib/upcoming.ts";
import type { Plan } from "../lib/week.ts";
import type { EntryOf, Work } from "../lib/work.ts";

type Tab = "open" | "upcoming" | "history";
const TABS = [["open", "Open"], ["upcoming", "Upcoming"], ["history", "History"]] as const;

interface InvRow {
  number: string;
  code: string;
  date: string;
  due: string;
  amount: number;
  status: ArItem["status"];
  paidOn: string;
  open: boolean;
  sending: boolean;
  late: boolean;
  word: string;
  mailEntry?: EntryOf<"mail">;
  draftEntry?: EntryOf<"draft">;
  ar?: ArItem;
  pdf: string;
}

const monthOf = (iso: string): string => (iso && iso.length >= 7 ? iso.slice(0, 7) : "");
const dueDay = (s: string): string => (/^\d{4}-/.test(s) ? md(s) : s);

function InvoiceDetailPane({ row, onBack }: { row: InvRow; onBack: () => void }) {
  const a = useActions(), label = useLabel();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const detail = a.invoiceDetail.get(row.number);
  const lines = detail?.lines ?? [];
  const item: OutboxItem | null = row.mailEntry?.item ?? null;
  const pdf = detail?.pdf || item?.pdf || row.pdf || "";
  const isDraft = row.status === "DRAFT";
  const visit = row.mailEntry?.visit ?? row.draftEntry?.visit;
  const mailState = row.mailEntry?.state;
  const sendState = cardState(mailState === "sending" ? "SEND" : mailState === "closing" ? "CLOSE_OUT" : undefined);
  const problem = item ? mailProblem(item) : "";
  const ar: ArItem = row.ar ?? row.draftEntry?.invoice ?? {
    number: row.number, code: row.code, invoiceDate: row.date, due: row.due,
    amount: row.amount, status: row.status, source: "ncpt-books", ageDays: 0,
    paidOn: row.paidOn, deposit: "", emailDraft: item ? true : false,
  };

  const cancel = async () => {
    if (!item) return;
    setBusy(true); setErr("");
    try { await a.cancelSend(item); }
    catch (x) { setErr(x instanceof Error ? x.message : "Could not save"); setBusy(false); }
  };

  return (
    <article className="preview" aria-label={`Invoice ${row.number}`}>
      <button type="button" className="back" onClick={onBack}>All invoices</button>
      <InvoicePaper
        number={row.number}
        date={row.date}
        due={row.due}
        billTo={label(row.code)}
        total={row.amount}
        lines={lines}
      />
      {detail?.delivery && <p className="say">Delivery: {detail.delivery}</p>}
      {row.open && isDraft && !row.sending && (
        <div className="acts">
          <span className="say">Wrong hours? Fix the calendar event, then</span>
          <Act kind="line" onClick={() => void a.refreshCalendar(row.number)}>Refresh from calendar</Act>
        </div>
      )}
      {row.open && isDraft && ar.emailDraft === true && (
        <div className="acts">
          <span className="say">Email draft is in Julie's Gmail drafts.</span>
          <a className="line" href="https://mail.google.com/mail/#drafts" target="_blank" rel="noopener noreferrer">Open Gmail drafts</a>
        </div>
      )}
      {row.open && visit && (
        <>
          {!isMonthly(visit) && visit.visitNotes.length > 0 && <p className="say"><NoteSay notes={visit.visitNotes} address /></p>}
          {isMonthly(visit) && visit.visitNotes.length > 0
            ? <MonthNotes notes={visit.visitNotes} code={row.code} />
            : <div className="acts"><NoteLinks notes={visit.visitNotes} /></div>}
        </>
      )}
      {row.open && !visit && isDraft && <p className="quiet">No visit check for this invoice.</p>}
      {pdf && (
        <div className="acts">
          <a className="line" href={pdf} target="_blank" rel="noopener noreferrer">Open PDF</a>
        </div>
      )}
      {item && (
        <>
          <h2 className="t-group after">Email</h2>
          <div className="letter">
            <dl>
              <dt>To</dt><dd>{item.to || <span className="late">No recipient on the draft</span>}</dd>
              {item.cc && <><dt>Cc</dt><dd>{item.cc}</dd></>}
              <dt>Subject</dt><dd>{item.subject}</dd>
              <dt>Attached</dt><dd>{item.pdf ? <a href={item.pdf} target="_blank" rel="noopener noreferrer">{item.attachment || "invoice PDF"}</a> : item.attachment || <span className="late">No PDF</span>}</dd>
            </dl>
            <div className="body">{item.body}</div>
          </div>
        </>
      )}
      {row.open && isDraft && (
        <div className="after">
          {mailState === "retry" && <p className="late">Your last request for this invoice did not go through. Check the email and try again.</p>}
          {mailState === "cancelled" && <p className="quiet">Send cancelled. Nothing was emailed.</p>}
          {row.sending && item && (
            <div className="acts">
              <Act kind="line" disabled={busy} onClick={cancel}>{busy ? "Saving..." : "Cancel send"}</Act>
              {err && <p className="late" role="alert">{err}</p>}
            </div>
          )}
          {item && item.status === "READY" && !row.sending && (
            <>
              <div className="send">
                <Act kind="solid" disabled={!canApprove(item) || sendState.approveDisabled} onClick={() => a.ask({ k: "send", item })}>Approve and send</Act>
                {problem && <p className="late">{problem}</p>}
              </div>
              <div className="apart">
                <p className="t-small quiet">Paying in person instead?</p>
                <Act kind="line" onClick={() => a.ask({ k: "closeout", item })}>Close without emailing</Act>
              </div>
            </>
          )}
          {!item && ar.emailDraft !== false && !row.sending && (
            <p className="quiet">This invoice has an email. {a.namesOn ? "It is not here yet; tap Refresh." : "Turn names on to read and send it."}</p>
          )}
          {!item && ar.emailDraft === false && !row.sending && (
            <>
              <p className="quiet">{a.canEmail ? "Not delivered yet. Draft the email, or hand it over." : "Emailing from here is not switched on yet."}</p>
              <div className="acts">
                {a.canEmail && <Act kind="solid" onClick={() => a.ask({ k: "mark", invoice: ar, action: "EMAIL_DRAFT" })}>Draft email</Act>}
                <Act kind="outline" onClick={() => a.ask({ k: "mark", invoice: ar, action: "MARK_ISSUED" })}>Handed it over</Act>
              </div>
            </>
          )}
          <div className="apart acts far">
            <span className="t-small quiet">{row.due && `Due ${dueDay(row.due)}`}</span>
            {ar.emailDraft === false && <Act kind="line" danger onClick={() => a.ask({ k: "mark", invoice: ar, action: "VOID" })}>Void this invoice</Act>}
          </div>
        </div>
      )}
    </article>
  );
}

/** Open: the email being read, while it still needs an answer. */
export function openMail(work: Work, number: string | null): EntryOf<"mail"> | undefined {
  return work.entries.find((e): e is EntryOf<"mail"> => e.kind === "mail" && e.part === "needs" && !!e.item && e.number === number);
}

/** Open: the no-email draft being reviewed, while it still needs an answer. */
export function openDraft(work: Work, number: string | null): EntryOf<"draft"> | undefined {
  return work.entries.find((e): e is EntryOf<"draft"> => e.kind === "draft" && e.part === "needs" && e.invoice.number === number);
}

export function InvoicesScreen({
  work,
  invoices,
  upcoming,
  plan,
  mail,
  closeMail,
  draft,
  closeDraft,
}: {
  work: Work;
  invoices: ArItem[];
  upcoming?: UpcomingRow[] | null;
  plan?: Plan | null;
  mail: string | null;
  closeMail: () => void;
  draft: string | null;
  closeDraft: () => void;
}) {
  const a = useActions(), label = useLabel(), desktop = useDesktop();
  const [tab, setTab] = useState<Tab>("open");
  const [selected, setSelected] = useState<string | null>(mail ?? draft);
  const [client, setClient] = useState("");

  const currentNum = selected ?? mail ?? draft;

  const { openRows, historyRows, clients } = useMemo(() => {
    const mailByNum = new Map<string, EntryOf<"mail">>();
    const draftByNum = new Map<string, EntryOf<"draft">>();
    for (const e of work.entries) {
      if (e.kind === "mail") mailByNum.set(e.number, e);
      if (e.kind === "draft") draftByNum.set(e.invoice.number, e);
    }

    const byNum = new Map<string, InvRow>();
    for (const inv of invoices) {
      const m = mailByNum.get(inv.number);
      const d = draftByNum.get(inv.number);
      const isOpen = inv.status !== "PAID" && inv.status !== "VOID" && inv.status !== "WRITTEN_OFF";
      const sending = m?.state === "sending" || m?.state === "closing" || !!d?.marked;
      // A mark (handed over, sent, void) waiting on the script is not a send.
      const late = (inv.status === "SENT" || inv.status === "ISSUED") && !!inv.due && inv.due < a.today;
      const word = sending
        ? d?.marked ? "Saving" : "Sending"
        : inv.status === "DRAFT"
          ? "To send"
          : inv.status === "SENT" || inv.status === "ISSUED"
            ? late ? "Awaiting payment, late" : "Awaiting payment"
            : inv.status === "VOID" ? "Void" : "Paid";
      byNum.set(inv.number, {
        number: inv.number,
        code: inv.code,
        date: inv.invoiceDate,
        due: inv.due,
        amount: inv.amount,
        status: inv.status,
        paidOn: inv.paidOn,
        open: isOpen,
        sending,
        late,
        word,
        mailEntry: m,
        draftEntry: d,
        ar: inv,
        pdf: m?.item?.pdf || d?.visit?.pdf || "",
      });
    }
    // Include any drafts/mails in work that aren't in App Invoices yet
    for (const [num, d] of draftByNum) {
      if (byNum.has(num)) continue;
      const inv = d.invoice;
      byNum.set(num, {
        number: num, code: inv.code, date: inv.invoiceDate, due: inv.due, amount: inv.amount,
        status: "DRAFT", paidOn: "", open: true, sending: !!d.marked, late: false,
        word: d.marked ? "Saving" : "To send", draftEntry: d, ar: inv, pdf: d.visit?.pdf || "",
      });
    }
    for (const [num, m] of mailByNum) {
      if (byNum.has(num) || m.state === "sent") continue;
      const sending = m.state === "sending" || m.state === "closing";
      byNum.set(num, {
        number: num, code: m.code, date: m.item?.date ?? "", due: m.item?.due ?? "", amount: m.amount,
        status: "DRAFT", paidOn: "", open: true, sending, late: false,
        word: sending ? "Sending" : "To send", mailEntry: m, pdf: m.item?.pdf || m.visit?.pdf || "",
      });
    }

    const all = [...byNum.values()];
    const openRows = all.filter((r) => r.open).sort((x, y) => y.date.localeCompare(x.date) || y.number.localeCompare(x.number));
    const historyRows = all.filter((r) => r.status === "PAID" || r.status === "VOID")
      .sort((x, y) => (y.paidOn || y.date).localeCompare(x.paidOn || x.date) || y.number.localeCompare(x.number));
    const clients = [...new Set(historyRows.map((r) => r.code))].sort((x, y) => label(x).localeCompare(label(y)));
    return { openRows, historyRows, clients };
  }, [work.entries, invoices, a.today, label]);

  const activeRow = currentNum ? [...openRows, ...historyRows].find((r) => r.number === currentNum) : undefined;
  const close = () => { setSelected(null); closeMail(); closeDraft(); };

  if (activeRow && !desktop) {
    return <InvoiceDetailPane key={activeRow.number} row={activeRow} onBack={close} />;
  }

  const filteredHistory = client ? historyRows.filter((r) => r.code === client) : historyRows;
  const months: { month: string; rows: InvRow[] }[] = [];
  for (const r of filteredHistory) {
    const m = monthOf(r.date) || "unknown";
    const last = months[months.length - 1];
    if (last && last.month === m) last.rows.push(r);
    else months.push({ month: m, rows: [r] });
  }

  const renderRow = (r: InvRow) => {
    const m = monthOf(r.date);
    return (
      <li key={r.number}>
        <button
          type="button"
          className="wrow"
          aria-current={activeRow?.number === r.number ? "true" : undefined}
          onClick={() => setSelected(r.number)}
        >
          <span>{label(r.code)}</span>
          <span className="nowrap">{money(r.amount)}</span>
          <span className="t-small">{[m ? monthWords(m, a.year) : r.date || r.number, r.status === "DRAFT" && (r.ar?.emailDraft || r.mailEntry) ? "Email draft in Gmail" : deliveryShort(a.invoiceDetail.get(r.number)?.delivery ?? "")].filter(Boolean).join(" · ")}</span>
          <span className={"t-small end" + (r.late ? " late" : "")}>{r.word}</span>
        </button>
      </li>
    );
  };

  const endDay = addDays(a.today, 6);
  // Not a hook: it sits below the early return above.
  const upcomingDays = (() => {
    const byDay = new Map<string, UpcomingRow[]>();
    const push = (date: string, r: UpcomingRow) => {
      const list = byDay.get(date) ?? [];
      list.push(r);
      byDay.set(date, list);
    };
    const nextVisitFor = (code: string): string | null => {
      if (!plan) return null;
      for (let i = 0; i < 7; i++) {
        const d = addDays(a.today, i);
        const day = plan.days.get(d);
        if (day?.stops.some((s) => s.kind === "VISIT" && s.codes.includes(code))) return d;
      }
      return null;
    };
    for (const r of upcoming ?? []) {
      if (r.state !== "UPCOMING" && r.state !== "READY") continue;
      if (isMonthly(r)) {
        const d = nextVisitFor(r.code);
        if (d) push(d, r);
      } else {
        const d = r.start.slice(0, 10);
        if (d >= a.today && d <= endDay) push(d, r);
      }
    }
    return [...byDay.entries()].sort((x, y) => x[0].localeCompare(y[0]));
  })();

  const renderUpcomingRow = (r: UpcomingRow) => {
    if (isMonthly(r)) {
      const done = r.visits ?? 0;
      const m = /(\d+)\s+of\s+(\d+)\s+visits/i.exec(r.note);
      const total = m ? Number(m[2]) : done;
      const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
      return (
        <li key={r.key} className="wrow" style={{ cursor: "default", display: "block" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span>{label(r.code)}</span>
            <span className="t-small quiet">{`Monthly: ${done} of ${total} visits done, ${money(r.amount ?? 0)} so far, bills ${md(r.readyAt || r.end)}`}</span>
          </div>
          <div aria-hidden="true" style={{ height: 4, background: "var(--line, #e5e5e5)", borderRadius: 2, marginTop: 6, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: "var(--ink, #111)" }} />
          </div>
        </li>
      );
    }
    return (
      <li key={r.key} className="wrow" style={{ cursor: "default" }}>
        <span>{label(r.code)}</span>
        <span className="nowrap">{money(r.amount ?? 0)}</span>
        <span className="t-small">{timeRange(r.start, r.end)}</span>
        <span className="t-small end quiet">{r.state === "READY" ? "Ready" : "Upcoming"}</span>
      </li>
    );
  };

  return (
    <div className="desk">
      <div className="list">
        <Head title="Invoices" />
        <div className="head" style={{ paddingTop: 0 }}>
          <TextTabs label="Show" value={tab} onChange={(t) => { setTab(t); setSelected(null); }} options={TABS} />
        </div>
        {tab === "open" ? (
          <section className="zone needs" style={{ paddingTop: "var(--s4)" }}>
            {openRows.length === 0 ? (
              <p className="quiet">Nothing open.</p>
            ) : (
              <ul className="wait">{openRows.map(renderRow)}</ul>
            )}
          </section>
        ) : tab === "upcoming" ? (
          <section className="zone needs" style={{ paddingTop: "var(--s4)" }}>
            <div className="acts"><Act kind="line" onClick={() => void a.refreshCalendar("")}>Refresh from calendar</Act></div>
            {upcomingDays.length === 0 ? (
              <p className="quiet">No visits in the next week.</p>
            ) : (
              upcomingDays.map(([date, rows]) => (
                <div key={date} className="group">
                  <h2 className="t-group">
                    <span>{dayShort(date)}</span>
                    <span className="quiet">{rows.length}</span>
                  </h2>
                  <ul className="wait">{rows.map(renderUpcomingRow)}</ul>
                </div>
              ))
            )}
          </section>
        ) : (
          <section className="zone needs" style={{ paddingTop: "var(--s4)" }}>
            <div className="picks" style={{ marginBottom: "var(--s5)" }}>
              <select value={client} onChange={(e) => setClient(e.target.value)} aria-label="Filter by client">
                <option value="">All clients</option>
                {clients.map((c) => <option key={c} value={c}>{label(c)}</option>)}
              </select>
            </div>
            {months.length === 0 ? (
              <p className="quiet">No history yet.</p>
            ) : (
              months.map((g) => (
                <div key={g.month} className="group">
                  <h2 className="t-group">
                    <span>{g.month === "unknown" ? "Other" : monthWords(g.month, a.year)}</span>
                    <span className="quiet">{g.rows.length}</span>
                  </h2>
                  <ul className="wait">{g.rows.map(renderRow)}</ul>
                </div>
              ))
            )}
          </section>
        )}
      </div>
      <div className="pane deskonly" aria-label="Invoice" role="region">
        {activeRow ? <InvoiceDetailPane key={activeRow.number} row={activeRow} onBack={close} /> : <p className="blank">Choose an invoice to read it here.</p>}
      </div>
    </div>
  );
}
