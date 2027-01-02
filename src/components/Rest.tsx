// "Waiting" (each row says what it waits for; no boxed buttons) and "Closed" (folded lines that open).
import { useState, type ReactNode } from "react";
import { dayLabel, weekLabel, weekStart } from "../lib/deadlines.ts";
import { failingTies } from "../lib/kits.ts";
import { matchCardState, money } from "../lib/parse.ts";
import { copyAmount } from "../lib/payroll.ts";
import { bankWords, bookingTarget, cap, clockWords, comingWhen, deadlineWords, distance, legLabel, methodWords, monthNotes, monthSoFar, owedDetail, owedWords, plural, scriptNote, shortDay, stop } from "../lib/say.ts";
import { billingLabel, dayShort, md, monthName, timeRange } from "../lib/upcoming.ts";
import { handOver, type ClosedGroup, type Entry, type EntryOf, type Failure, type Group, type WaitingGroup, type WorkScreen } from "../lib/work.ts";
import { useActions } from "./actions.ts";
import { useLabel } from "./NamesContext.tsx";
import { capped, matchTitle, MonthRows, More } from "./Needs.tsx";
import { Act, Copy, Out } from "./ui.tsx";

interface RowProps { name: ReactNode; right?: ReactNode; detail?: ReactNode; end?: ReactNode; late?: boolean; more?: ReactNode; children?: ReactNode }
/** Name and amount, then the detail and what it waits for. With children it opens. */
export function Row({ name, right, detail, end, late, more, children }: RowProps) {
  const body = (
    <div className="wrow">
      <span>{name}</span><span className="nowrap">{right}</span>
      {(detail || end) && <><span className="t-small">{detail}</span><span className={"t-small end" + (late ? " late" : "")}>{end}</span></>}
      {more && <span className="t-small wide">{more}</span>}
    </div>
  );
  return <li>{children ? <details><summary>{body}</summary><div className="more">{children}</div></details> : body}</li>;
}

const REQUEST_WORDS = { sending: "sends within a minute", closing: "closed without emailing. The draft is discarded within a minute", nopreview: "drafted; tap Refresh for the preview" } as const;
const MARKED = { MARK_ISSUED: "Marked issued. It moves in about a minute", MARK_SENT: "Marked sent. It moves in about a minute", VOID: "Voided. It moves in about a minute", EMAIL_DRAFT: "Making the email draft. About a minute" } as const;

function SendingRow({ e }: { e: EntryOf<"mail"> }) {
  const label = useLabel(), a = useActions();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cancel = async () => { setBusy(true); setErr(""); try { await a.cancelSend(e.item!); } catch (x) { setErr(x instanceof Error ? x.message : "Could not save"); setBusy(false); } };
  if (e.state !== "sending" || !e.item) {
    const pdf = e.state === "nopreview" ? e.visit?.pdf : "";
    return <Row name={label(e.code)} right={money(e.amount)} more={<>{`Invoice ${e.number}, ${REQUEST_WORDS[e.state as keyof typeof REQUEST_WORDS]}`}{pdf && <>{" "}<Out href={pdf}>Open the invoice</Out></>}</>} />;
  }
  return (
    <li><div className="wrow leg">
      <span>{label(e.code)}</span><span className="nowrap">{money(e.amount)}</span>
      <span className="t-small">Invoice {e.number}, {REQUEST_WORDS.sending}</span>
      <button type="button" className="line" disabled={busy} onClick={cancel} aria-label={`Cancel sending invoice ${e.number}`}>{busy ? "Saving..." : "Cancel send"}</button>
      {err && <span className="late t-small wide" role="alert">{stop(err)}</span>}
    </div></li>
  );
}

/** What a deadline lets you do, as text: anything can still be done early. */
function DeadlineActs({ e }: { e: EntryOf<"deadline"> }) {
  const a = useActions(), d = e.deadline;
  return (
    <>
      {e.kit && <div className="acts"><Act kind="line" onClick={() => a.openKit(e.kit!)}>Open the filing kit</Act></div>}
      {e.toPayroll && <div className="acts"><Act kind="line" onClick={() => a.go("payroll")}>Open the payroll run</Act></div>}
      {e.canCheck && <div className="acts far"><Act kind="line" onClick={() => a.ask({ k: "check", deadline: d, mark: "Done" })}>Mark done</Act><Act kind="line" onClick={() => a.ask({ k: "check", deadline: d, mark: "Not needed" })}>Not needed</Act></div>}
    </>
  );
}

function WaitRow({ e }: { e: Entry }) {
  const label = useLabel(), a = useActions();
  switch (e.kind) {
    case "visit": {
      const r = e.row, name = label(r.code), amt = r.amount === null ? "" : money(r.amount), note = scriptNote(r);
      if (e.state === "month") {
        const check = monthNotes(r.visitNotes).toCheck;
        return (
          <Row name={name} right={amt} detail={`${monthName(r.invoiceDate || r.start)}, monthly: ${monthSoFar(r)} so far${check ? `. ${plural(check, "note")} to check` : ""}`} end={`Bills ${md(r.readyAt || r.end)}`} more={note}>
            {r.visitNotes.length > 0 && <MonthRows notes={r.visitNotes} code={r.code} />}
          </Row>
        );
      }
      if (e.state === "coming") return <Row name={name} right={amt} detail={`${comingWhen(r, a.today)}, ${billingLabel(r.billing)}`} end="Not started" more={note} />;
      if (e.state === "wave") return <Row name={name} right={amt} detail={`${comingWhen(r, a.today)}, bill in Wave`} end={r.start.slice(0, 10) > a.today ? "Not started" : ""} more={note.replace(/^Before the start date: bill in Wave\.$/i, "")} />;
      if (e.state === "requested") return <Row name={name} right={amt} more={`Requested. The draft appears ${handOver(r) ? "within about 15 minutes" : "in about a minute"}; tap Refresh`} />;
      if (e.state === "nokey") return <Row name={name} right={amt} detail={comingWhen(r, a.today)} end="Tap Refresh" more="This visit cannot be invoiced yet. Tap Refresh." />;
      const inv = r.number ? `Invoice ${r.number}` : "Invoice";
      const tail = !a.namesOn && r.email === "Y" ? "Turn names on to read and send the email" : "tap Refresh";
      return <Row name={name} right={amt} more={<>{`${inv} drafted; ${tail}`}{r.pdf && <>{" "}<Out href={r.pdf}>Open the invoice</Out></>}</>} />;
    }
    case "mail": return <SendingRow e={e} />;
    case "unlinked": return <Row name={`${dayShort(e.row.start)}, ${timeRange(e.row.start, e.row.end)}`} more="Saved. It shows as a visit, or goes away, in about a minute; tap Refresh" />;
    case "prospect": {
      const name = label(e.code), calls = e.calls.map((l) => dayShort(l.start)).join(", ");
      const row = (
        <div className="wrow">
          <span>{name}</span><span className="nowrap">{e.price === null ? "" : `${money(e.price)}/h quoted`}</span>
          <span className="t-small wide">{e.saved ? "Saved; tap Refresh in a minute" : calls ? `Called ${calls}` : "Prospect"}</span>
        </div>
      );
      if (e.saved) return <li>{row}</li>;
      return (
        <li className="prospect">
          <details><summary>{row}</summary><div className="more">
            <p>When they book, put the visit on the calendar, then pick them under Calendar visits to link. That starts billing.</p>
            {e.calls.length > 0 && <div className="acts">{e.calls.map((l) => <button key={l.key} type="button" className="line" onClick={() => a.ask({ k: "unlink", link: l })}>Undo {dayShort(l.start)}</button>)}</div>}
          </div></details>
          <button type="button" className="line" onClick={() => a.ask({ k: "drop", code: e.code })} aria-label={`Archive ${name}`}>Archive</button>
        </li>
      );
    }
    case "draft": return <Row name={label(e.invoice.code)} right={money(e.invoice.amount)} detail={`Invoice ${e.invoice.number}`} more={<>{e.marked && MARKED[e.marked]}{e.visit?.pdf && <>{e.marked ? " " : ""}<Out href={e.visit.pdf}>Open the invoice</Out></>}</>} />;
    case "owed": return <Row name={label(e.invoice.code)} right={money(e.invoice.amount)} detail={owedDetail(e.invoice)} end={owedWords(e.invoice, a.today)} late={e.late} />;
    case "match": return <Row name={matchTitle(e.match)} right={e.match.code && label(e.match.code)} more={matchCardState(e.answer).message.replace(" (Refresh)", "; tap Refresh")} />;
    case "bank": return <Row name={label(e.tx.description) || "(no description)"} right={money(e.tx.amount)} detail={`Will be booked to ${bookingTarget(a.latest.get(e.tx.entry)?.account ?? "", a.accountNames)}`.replace("booked to ignore", "ignored")} end="Within the hour" />;
    case "run": return <Row name={`Payroll run ${e.run.ref}`} detail={`${e.recorded === "REVOKE" ? "Revoke" : "Approval"} recorded.`} end="Within the hour" />;
    case "leg": {
      const l = e.leg, when = l.status === "n/a" ? "Nothing to send" : l.clearBy ? `Clear by ${dayLabel(l.clearBy)}` : "No date";
      return (
        <li><div className="wrow leg">
          <span>{legLabel(l)}</span><span className="nowrap">{l.expected === null ? "" : money(l.expected)}</span>
          <span className="t-small">{when}</span>{l.expected !== null ? <Copy value={copyAmount(l.expected)} label={l.label} /> : <span />}
          {l.portal && <span className="wide"><Out href={l.portal}>Open the portal</Out></span>}
        </div></li>
      );
    }
    case "kit": {
      const k = e.kit, w = k.status === "blocked" ? `Blocked: ${k.blocked[0] ?? "see the kit"}` : k.status === "verify" ? `To verify${k.verify[0] ? `: ${k.verify[0]}` : ""}` : failingTies(k).length ? `${plural(failingTies(k).length, "tie-out")} failing` : "Ready to file";
      return <li><button type="button" className="wrow" onClick={() => a.openKit(k)}><span>{k.title}, {k.period}</span><span className="nowrap">{e.due ? shortDay(e.due) : "No date"}</span><span className="t-small">{w}</span><span className="t-small end">{e.daysLeft === null ? "" : distance(e.daysLeft)}</span></button></li>;
    }
    case "deadline": {
      const d = e.deadline;
      if (e.approvedRun) return <Row name={d.title} right={d.due && shortDay(d.due)} more="The run is approved. What is left is its payments."><DeadlineActs e={e} /></Row>;
      const first = d.state === "blocked" ? `Blocked: ${d.blocker || "waiting on something else"}` : d.state !== "open" && d.verify ? `To verify: ${d.verify}` : cap(methodWords(d));
      const rest = deadlineWords(d), opens = !!rest || !!e.kit || e.toPayroll || e.canCheck;
      return (
        <Row name={d.title} right={d.due ? shortDay(d.due) : "No date"} detail={first} end={d.daysLeft === null ? "" : distance(d.daysLeft)}>
          {opens && <>{rest && <p className="t-small quiet">{rest}</p>}<DeadlineActs e={e} /></>}
        </Row>
      );
    }
    default: return null;
  }
}

const WAITS: Record<WaitingGroup, string> = {
  payment: "For payment", goout: "To go out", prospects: "Prospects", visit: "For the visit", first: "For something else first", date: "For a date",
  forbank: "For the bank", hourly: "For the hourly update", nodate: "No date yet", later: "Later than 90 days",
};
const total = (list: Entry[]): number => Math.round(list.reduce((s, e) => s + (e.kind === "owed" || e.kind === "paid" ? e.invoice.amount : 0), 0) * 100) / 100;

function WaitGroup({ g, list, screen, cleared }: { g: WaitingGroup; list: Entry[]; screen: WorkScreen; cleared?: string }) {
  const { shown, more } = capped(list, g, screen);
  const rows = <ul className="wait">{shown.map((e) => <WaitRow key={e.id} e={e} />)}</ul>;
  if (g === "later") return <div className="group"><details><summary className="fold"><span>{WAITS[g]}</span><span className="quiet">{list.length}</span></summary>{rows}</details></div>;
  if (g === "date" && screen !== "kits") {
    const weeks = new Map<string, Entry[]>();
    for (const e of shown) if (e.kind === "deadline") { const k = weekStart(e.deadline.due); weeks.set(k, [...(weeks.get(k) ?? []), e]); }
    return <>{[...weeks].map(([k, es]) => <div key={k} className="group"><h3 className="t-group"><span>{weekLabel(k)}</span><span className="quiet">{es.length}</span></h3><ul className="wait">{es.map((e) => <WaitRow key={e.id} e={e} />)}</ul></div>)}<More n={more} group={g} /></>;
  }
  const note = g === "payment" ? money(total(list)) : g === "forbank" && cleared ? cleared : String(list.length);
  return <div className="group" data-at={g}><h3 className="t-group"><span>{WAITS[g]}</span><span className="quiet">{note}</span></h3>{rows}<More n={more} group={g} /></div>;
}

export function WaitingList({ list, screen, failures, cleared }: { list: Entry[]; screen: WorkScreen; failures: Failure[]; cleared?: string }) {
  const groups = [...new Set(list.map((e) => e.group))] as WaitingGroup[];
  const failed = failures.find((f) => f.id === "visits"); // the visits feed both parts
  if (screen === "tx") return <>{list.length ? <ul className="wait">{list.map((e) => <WaitRow key={e.id} e={e} />)}</ul> : <p className="none">Nothing is waiting.</p>}<p className="t-small quiet after">Changes are applied to the books once an hour.</p></>;
  return (
    <>
      {!list.length && !failed && <p className="none">Nothing is waiting.</p>}
      {groups.map((g) => <WaitGroup key={g} g={g} list={list.filter((e) => e.group === g)} screen={screen} cleared={cleared} />)}
      {failed && <div className="group"><h3 className="t-group"><span>{WAITS.visit}</span></h3><p className="late failed">{failed.text}</p></div>}
    </>
  );
}

const DONE: Record<ClosedGroup, string> = {
  paid: "Paid, last 30 days", emails: "Emails sent, last 30 days", billed: "Visits already invoiced", linked: "Calendar visits you linked", lines: "Bank lines, last 7 days", approval: "Run approved",
  cleared: "Payments cleared", filed: "Filed", done: "Done", exempt: "Exempt",
};

function ClosedRow({ e }: { e: Entry }) {
  const label = useLabel(), a = useActions();
  switch (e.kind) {
    case "linked": {
      const l = e.link, when = `${dayShort(l.start)}, ${timeRange(l.start, l.end)}`;
      return (
        <li><div className="wrow leg">
          <span>{l.code ? label(l.code) : "Not a visit"}</span><span className="nowrap">{when}</span>
          {e.undoing ? <span className="t-small wide">Undo saved; tap Refresh in a minute</span>
            : e.invoiced ? <span className="t-small wide">Invoice {e.invoiced}. Void it first to undo the link</span>
            : <><span className="t-small">{l.kind === "PROSPECT" ? "Prospect call" : l.code ? "Linked" : "Left out"}</span><button type="button" className="line" onClick={() => a.ask({ k: "unlink", link: l })} aria-label={`Undo ${when}`}>Undo</button></>}
        </div></li>
      );
    }
    case "paid": return <Row name={label(e.invoice.code)} right={money(e.invoice.amount)} detail={`Invoice ${e.invoice.number}${e.invoice.paidOn ? `, paid ${md(e.invoice.paidOn)}` : ""}`} end={cap(e.invoice.deposit)} />;
    case "mail": return <Row name={label(e.code)} right={money(e.amount)} detail={`Invoice ${e.number}`} end={e.item && md(e.item.prepared)} />;
    case "visit": return <Row name={label(e.row.code)} right={e.row.amount === null ? "" : money(e.row.amount)} detail={`${e.row.billing === "monthly" ? monthSoFar(e.row) : comingWhen(e.row, a.today) || clockWords(e.row.start)}, invoice ${e.row.number || "?"}`} end={cap(e.row.state.toLowerCase())} />;
    case "bank": {
      const w = bankWords(e.tx, a.latest, a.accountNames);
      return <li><button type="button" className="wrow" onClick={() => a.ask({ k: "book", tx: e.tx })}><span>{label(e.tx.description) || "(no description)"}</span><span className="nowrap">{money(e.tx.amount)}</span><span className="t-small">{md(e.tx.date)}, {e.tx.account}</span><span className="t-small end">{label(w.text)}</span>{e.rejected && <span className="t-small late wide">The last change was not applied: {stop(e.rejected)}</span>}</button></li>;
    }
    case "run": return <Row name={`Payroll run ${e.run.ref}`} right="Approved" detail={e.run.approvalDetail} />;
    case "leg": return <Row name={legLabel(e.leg)} right={money(e.leg.expected)} detail={`Cleared${e.leg.clearedOn ? " " + md(e.leg.clearedOn) : ""}${e.leg.clearedAmount !== null && e.leg.clearedAmount !== e.leg.expected ? ` for ${money(e.leg.clearedAmount)}` : ""}`} end="Matched" more={e.leg.personalOn && `Also arrived in the personal account ${dayLabel(e.leg.personalOn)}.`} />;
    case "kit": return <li><button type="button" className="wrow" onClick={() => a.openKit(e.kit)}><span>{e.kit.title}, {e.kit.period}</span><span>Filed</span></button></li>;
    case "deadline": return <Row name={e.deadline.title} right={e.deadline.due && shortDay(e.deadline.due)} detail={[e.deadline.period && `For ${e.deadline.period}`, e.deadline.state === "exempt" ? e.deadline.note : ""].filter(Boolean).join(". ")} end={e.deadline.state === "exempt" ? "Exempt" : "Done"} />;
    default: return null;
  }
}

export function ClosedList({ list, screen }: { list: Entry[]; screen: WorkScreen }) {
  const groups = [...new Set(list.map((e) => e.group))] as ClosedGroup[];
  return <div className="shut">{groups.map((g: Group & ClosedGroup) => {
    const all = list.filter((e) => e.group === g), earlier = all.filter((e) => e.kind === "deadline" && e.earlier).length;
    const rows = all.filter((e) => !(e.kind === "deadline" && e.earlier));
    return (
      <details key={g}>
        <summary className="fold"><span className="tick">{DONE[g]}</span><span className="quiet">{g === "paid" && screen === "ar" ? money(total(all)) : all.length}</span></summary>
        <ul className="wait">
          {rows.map((e) => <ClosedRow key={e.id} e={e} />)}
          {earlier > 0 && <Row name={`${earlier} finished earlier`} />}
        </ul>
      </details>
    );
  })}</div>;
}
