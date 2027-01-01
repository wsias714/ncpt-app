// "Needs you": the lead (large, with the one solid button), then rows, grouped by kind.
import { useContext, type ReactNode } from "react";
import { dayLabel } from "../lib/deadlines.ts";
import { mileageNote } from "../lib/mileage.ts";
import { invoiceWords, money, RAIL_LABEL, type Match } from "../lib/parse.ts";
import { failingTies } from "../lib/kits.ts";
import { blockers } from "../lib/payroll.ts";
import type { OutboxItem } from "../lib/outbox.ts";
import { addressWords, blockerWords, cap, deadlineWords, distance, dueWords, monthNotes, noteWords, payTitle, plural, scriptNote, shortDay, stop, unnoted, varianceWords, visitWhen } from "../lib/say.ts";
import { billingLabel, dayShort, isMonthly, md, missingNote, noteLink, timeRange, type VisitNote } from "../lib/upcoming.ts";
import { handOver, type Entry, type Failure, type Group, type View, type WorkScreen } from "../lib/work.ts";
import { useActions, type Actions } from "./actions.ts";
import { useLabel } from "./NamesContext.tsx";
import { Act, Copy, Fenced, Out } from "./ui.tsx";

export const matchTitle = (m: Match): string => `${money(m.amount)}, ${/zelle|venmo/i.test(RAIL_LABEL[m.rail]) ? RAIL_LABEL[m.rail] : RAIL_LABEL[m.rail].toLowerCase()}`;

/** Why an email cannot be approved, or "". The same three things `canApprove` checks. */
export function mailProblem(i: OutboxItem): string {
  if (!/@/.test(i.to)) return "There is no recipient on the draft.";
  if (!i.attachment) return "There is no PDF on the draft.";
  return i.fingerprint && i.status === "READY" ? "" : "The draft is not ready to approve. Tap Refresh.";
}

/** The note check for one visit, as part of its sentence. Two people seen together are named. */
export function NoteSay({ notes, address = false }: { notes: VisitNote[]; address?: boolean }) {
  const label = useLabel();
  return <>{notes.map((v, n) => {
    const w = noteWords(v), a = address ? addressWords(v) : "";
    if (!w.text && !a) return null;
    return (
      <span key={n}>{notes.length > 1 && `${label(v.code)}: `}
        {w.text && <span className={w.late ? "late" : w.good ? "ok" : ""}>{w.text}.</span>}{w.text && a ? " " : ""}
        {a && <span className={v.address ? "" : "late"}>{a}.</span>}{" "}
      </span>
    );
  })}</>;
}
export function NoteLinks({ notes }: { notes: VisitNote[] }) {
  const label = useLabel();
  const linked = notes.filter(noteLink);
  return <>{linked.map((v, n) => <Out key={n} href={noteLink(v)}>Open note{linked.length > 1 ? `, ${label(v.code)}` : ""}</Out>)}</>;
}
/** A month's visits, one line each. */
export function MonthRows({ notes, code }: { notes: VisitNote[]; code: string }) {
  const label = useLabel();
  return (
    <ul className="visits">
      {notes.map((v, n) => {
        const w = noteWords(v), a = v.address ? "" : addressWords(v);
        return (
          <li key={n}>
            <span>{dayShort(v.date)}{v.code !== code ? `, ${label(v.code)}` : ""}<small className={w.late || a ? "late" : ""}>{[w.text || (v.over ? "" : "Not started"), a].filter(Boolean).join(". ")}</small></span>
            {noteLink(v) && <Out href={noteLink(v)}>Open note</Out>}
          </li>
        );
      })}
    </ul>
  );
}
export function MonthNotes({ notes, code }: { notes: VisitNote[]; code: string }) {
  const m = monthNotes(notes);
  return <details className="notes"><summary className={"line" + (m.toCheck ? " late" : "")}>{m.text}</summary><MonthRows notes={notes} code={code} /></details>;
}

type Kind = "solid" | "outline";
interface Words {
  name: string; amt?: string;
  when?: { iso: string; left: number | null }; // the date is the subject: above the lead, at the left on Due
  due?: ReactNode; // the same date inside the sentence, everywhere else
  say: ReactNode;
  act?: (k: Kind) => ReactNode; second?: ReactNode; // second sits under a lead's solid button
  how?: "far" | "even" | "";
  apart?: ReactNode; extra?: ReactNode;
}

/** The invoice PDF in Julie's Drive: the first thing to do with a draft that has no email. */
function OpenInvoice({ href }: { href: string }) {
  const hers = useContext(Fenced);
  return <a className={hers ? "line" : "solid"} href={href} target="_blank" rel="noopener noreferrer">Open the invoice</a>;
}

function words(e: Entry, a: Actions, label: (s: string) => string, screen: WorkScreen): Words | null {
  switch (e.kind) {
    case "visit": {
      const r = e.row, late = unnoted(r) || (!r.visitNotes.length && missingNote(r)), note = scriptNote(r), miles = mileageNote(a.mileage?.get(r.key));
      return {
        name: label(r.code), amt: r.amount === null ? "" : money(r.amount),
        say: <>{visitWhen(r, a.today)}, {r.billing === "at_visit" ? "billed at the visit" : billingLabel(r.billing)}.{" "}
          {e.state === "retry" && <span className="late">The last request did not go through. Try again. </span>}
          {isMonthly(r) ? "" : <NoteSay notes={r.visitNotes} />}
          {late ? <>{!r.visitNotes.length && !note && <span className="late">No note yet. </span>}Bill only if the visit happened as booked. </> : ""}
          {!late && handOver(r) && "Create the invoice, then hand it over. "}
          {note && note + " "}{miles && miles + "."}</>,
        extra: isMonthly(r) && r.visitNotes.length > 0 && <MonthNotes notes={r.visitNotes} code={r.code} />,
        act: (k) => <Act kind={k} onClick={() => a.ask({ k: "create", row: r })}>Create invoice</Act>,
      };
    }
    case "unlinked": {
      const r = e.row;
      return {
        name: `${dayShort(r.start)}, ${timeRange(r.start, r.end)}`,
        say: <>{e.state === "retry" && <span className="late">The last answer did not go through. Try again. </span>}Calendar visit with no client. {r.code && <>Looks like <b>{label(r.code)}</b>. </>}{r.note && stop(r.note)}</>,
        act: (k) => <Act kind={k} onClick={() => a.ask({ k: "link", row: r })}>Say who it was</Act>,
      };
    }
    case "mail": {
      if (!e.item) return null;
      const problem = mailProblem(e.item);
      return {
        name: label(e.code), amt: money(e.amount),
        say: <>Invoice {e.number} is drafted.{" "}
          {e.state === "retry" ? <span className="late">Your last request did not go through. Read the email again and retry. </span>
            : e.state === "cancelled" ? "Send cancelled. Nothing was emailed. " : problem ? "" : "Read the email, then approve it. "}
          {problem && <span className="late">{problem} </span>}
          {e.visit && !isMonthly(e.visit) && <NoteSay notes={e.visit.visitNotes} />}
          {e.visit && isMonthly(e.visit) && e.visit.visitNotes.length > 0 && <span className={monthNotes(e.visit.visitNotes).toCheck ? "late" : ""}>{monthNotes(e.visit.visitNotes).text}.</span>}</>,
        act: (k) => <Act kind={k} onClick={() => a.readMail(e.number)}>Read the email</Act>,
      };
    }
    case "draft": {
      const i = e.invoice, v = e.visit, notes = v?.visitNotes ?? [], pdf = v?.pdf ?? "";
      const meta = [
        i.invoiceDate ? `dated ${md(i.invoiceDate)}` : "",
        i.due ? `due ${md(i.due)}` : "",
        v && v.visits !== null ? plural(v.visits, "visit") : "",
        v && v.hours !== null ? `${v.hours} h` : "",
      ].filter(Boolean).join(", ");
      return {
        name: label(i.code), amt: money(i.amount),
        say: <>Invoice {i.number}{meta ? `, ${meta},` : ""} has no email for this client. {pdf ? "Open the invoice and check it, then hand it over or send it, then say which." : "How did it get to them?"} <NoteSay notes={notes} /></>,
        act: () => <>{pdf && <OpenInvoice href={pdf} />}<Act onClick={() => a.ask({ k: "mark", invoice: i, action: "MARK_ISSUED" })}>Handed it over</Act><Act onClick={() => a.ask({ k: "mark", invoice: i, action: "MARK_SENT" })}>Sent it another way</Act></>,
        apart: <><span><NoteLinks notes={notes} /></span><Act kind="line" danger onClick={() => a.ask({ k: "mark", invoice: i, action: "VOID" })}>Void this invoice</Act></>,
      };
    }
    case "run": {
      const run = e.run, block = blockers(run), state = { none: "Not approved", stale: "Approval out of date", revoked: "Approval revoked", approved: "Approved" }[run.approval];
      return {
        name: `Payroll run ${run.ref}`,
        when: run.runBy ? { iso: run.runBy, left: daysLeft(run.runBy, a.today) } : undefined,
        due: run.runBy && <span className={e.late ? "late" : ""}>{dueWords(run.runBy, daysLeft(run.runBy, a.today))}. </span>,
        say: <>{state}. {run.approval === "stale" && "The figures changed since this was approved. "}
          {!run.trackerOk ? <span className="late">{stop(run.trackerWhy || "The payroll tracker is unavailable")} </span>
            : block.length ? <span className="late">{plural(block.length, "check is", "checks are")} blocking it. </span> : "No check is blocking it. "}Review the figures, then approve.</>,
        act: (k) => <Act kind={k} onClick={() => a.go("payroll")}>Open the payroll run</Act>,
      };
    }
    case "leg": {
      const l = e.leg, off = l.status === "mismatch", left = l.clearBy ? daysLeft(l.clearBy, a.today) : null;
      const bank = off
        ? <span className="late">Bank shows {l.clearedAmount !== null ? money(l.clearedAmount) : "a different amount"}{l.diff !== null ? `, ${money(Math.abs(l.diff))} off` : ""}{l.clearedOn ? `, on ${dayLabel(l.clearedOn)}` : ""}.</span>
        : "The bank does not show it yet.";
      return {
        name: payTitle(l), amt: l.expected === null ? "" : money(l.expected), when: l.clearBy ? { iso: l.clearBy, left } : undefined,
        due: l.clearBy && left !== null && <span className={left < 0 ? "late" : ""}>{left < 0 ? `Was due ${dayLabel(l.clearBy)}, ${distance(left)}.` : `Clear by ${dayLabel(l.clearBy)}.`} </span>,
        say: bank,
        act: (k) => (screen === "payroll" && l.expected !== null
          ? <Copy kind={k} value={l.expected.toFixed(2)} label={l.label}>Copy the amount</Copy>
          : <Act kind={k} onClick={() => a.go("payroll")}>Open the payroll run</Act>),
        second: screen === "payroll" && l.portal ? <Out href={l.portal}>Open the portal</Out> : undefined,
      };
    }
    case "deadline": {
      const d = e.deadline;
      const checks = e.canCheck && <><Act onClick={() => a.ask({ k: "check", deadline: d, mark: "Done" })}>Mark done</Act><Act kind="line" onClick={() => a.ask({ k: "check", deadline: d, mark: "Not needed" })}>Not needed</Act></>;
      const open = e.kit || e.toPayroll;
      return {
        name: d.title, when: d.due ? { iso: d.due, left: d.daysLeft } : undefined,
        due: d.due && d.daysLeft !== null && <span className={d.daysLeft < 0 ? "late" : ""}>{dueWords(d.due, d.daysLeft)}. </span>,
        say: <>{d.state === "blocked" && <span className="late">Blocked: {stop(d.blocker || "waiting on something else")} </span>}{deadlineWords(d)}</>,
        how: open ? "" : "far",
        act: open ? (k) => (e.kit ? <Act kind={k} onClick={() => a.openKit(e.kit!)}>Open the filing kit</Act> : <Act kind={k} onClick={() => a.go("payroll")}>Open the payroll run</Act>)
          : checks ? () => checks : undefined,
        apart: open && checks ? checks : undefined,
      };
    }
    case "kit": {
      const failing = failingTies(e.kit).length;
      return {
        name: `${e.kit.title}, ${e.kit.period}`, when: e.due ? { iso: e.due, left: e.daysLeft } : undefined,
        due: e.due && e.daysLeft !== null && <span className={e.daysLeft < 0 ? "late" : ""}>{dueWords(e.due, e.daysLeft)}. </span>,
        say: <>{failing > 0 && <span className="late">{plural(failing, "tie-out")} failing. </span>}{e.kit.blocked[0] && <span className="late">Blocked: {stop(e.kit.blocked[0])} </span>}{e.kit.verify[0] && `To verify: ${stop(e.kit.verify[0])} `}Open the kit to see the figures.</>,
        act: (k) => <Act kind={k} onClick={() => a.openKit(e.kit)}>Open the filing kit</Act>,
      };
    }
    case "match": {
      const m = e.match, high = m.confidence === "high", low = m.confidence === "low", who = m.code ? label(m.code) : "";
      const yes = (k: Kind) => <Act kind={k} onClick={() => a.ask({ k: "match", match: m, choice: "APPROVE" })}>Approve</Act>;
      const no = <Act kind={low ? "outline" : "line"} onClick={() => a.ask({ k: "match", match: m, choice: "REJECT" })}>Not this one</Act>;
      return {
        name: matchTitle(m),
        say: <>{!high && <span className="late">{cap(m.confidence)} confidence. </span>}Deposited {md(m.date)}. {high ? "Looks like" : "Might be"} {invoiceWords(m.invoices)}{who && <>, <b>{who}</b></>}{m.invoiceTotal !== null ? `, ${money(m.invoiceTotal)}` : ""}. {stop(m.why)}{" "}
          {m.variance && <span className="late">{varianceWords(m.variance)} </span>}{high ? "High confidence." : <Alternatives m={m} />}</>,
        act: (k) => (k === "solid" ? yes(k) : <>{yes(k)}{no}</>), second: no, how: low ? "even" : "",
      };
    }
    default: return null;
  }
}
const daysLeft = (iso: string, today: string): number => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);

/** "Could also be X, invoice 9106, or Y, invoice 9102." */
export function Alternatives({ m }: { m: Match }) {
  const label = useLabel();
  if (!m.alternatives.length) return null;
  return <>Could also be {m.alternatives.map((x, n) => <span key={n}>{n > 0 ? ", or " : ""}{label(x.code)}, {invoiceWords(x.invoices)}</span>)}.</>;
}

function Item({ e, lead, current, screen }: { e: Entry; lead: boolean; current?: boolean; screen: WorkScreen }) {
  const a = useActions(), label = useLabel(), x = words(e, a, label, screen);
  if (!x) return null;
  const dated = screen === "deadlines" && !!x.when;
  const left = x.when?.left ?? null;
  if (lead) {
    return (
      <div className="lead">
        {x.when && <div className={left !== null && left < 0 ? "late" : "quiet"}>{left !== null && left < 0 ? "" : "Due "}{dayLabel(x.when.iso)}{left !== null && `, ${left < 0 ? distance(left) : left <= 1 ? distance(left).toLowerCase() : "in " + distance(left)}`}</div>}
        <h3 className={"t-lead" + (String(x.name).length > 28 ? " long" : "")}>{x.name}</h3>
        {x.amt && <div className="amt">{x.amt}</div>}
        <p className="say">{x.say}</p>
        {x.extra}
        {x.act?.("solid")}
        {x.second && <div className="second">{x.second}</div>}
        {x.apart && <div className="apart">{x.apart}</div>}
      </div>
    );
  }
  const acts = x.act && <div className={"acts " + (x.how ?? "")}>{x.act("outline")}{e.kind === "leg" && x.second}</div>;
  if (dated) {
    return (
      <div className="item"><div className="dated">
        <div><div className="when">{shortDay(x.when!.iso)}</div><div className={"t-small " + (left !== null && left < 0 ? "late" : "quiet")}>{left === null ? "" : distance(left)}</div></div>
        <div><h3 className="t-name">{x.name}</h3><p className="say">{x.amt ? `${x.amt}. ` : ""}{x.say}</p>{acts}{x.apart && <div className="apart">{x.apart}</div>}</div>
      </div></div>
    );
  }
  return (
    <div className="item" aria-current={current || undefined}>
      <div className="pair"><h3 className="t-name">{x.name}</h3>{x.amt && <span className="amt">{x.amt}</span>}</div>
      <p className="say">{x.due}{x.say}</p>
      {x.extra}{acts}
      {x.apart && <div className="apart">{x.apart}</div>}
    </div>
  );
}

/** A fix the app cannot make: plain text, no button. */
export function FixRow({ e }: { e: Entry }) {
  const label = useLabel(), { year } = useActions();
  const [what, how] = e.kind === "address" ? [`${e.note.code ? label(e.note.code) : `Calendar entry at ${timeRange(e.time, "")}`}, ${dayShort(e.note.date)}`, `Add the address to the calendar event${e.onFile ? ". It is on the client sheet" : ""}`]
    : e.kind === "blocker" ? [blockerWords(e.text, year), "Blocks closing the month. Fix it in the books"]
    : e.kind === "client" ? [`${label(e.row.code)}${e.row.status ? `, ${/^new$/i.test(e.row.status) ? "new client" : e.row.status.toLowerCase()}` : ""}`, `${cap(e.row.needs.join(", "))}, in the Client Roster tab of the NCPT Books sheet`]
    : ["", ""];
  return <li><div className="wrow"><span className="wide">{what}</span><span className="t-small wide">{how}</span></div></li>;
}

function BankRow({ e }: { e: Entry & { kind: "bank" } }) {
  const label = useLabel(), a = useActions();
  return (
    <li className="brow">
      <span className="d">{label(e.tx.description) || "(no description)"}</span><span className="a nowrap">{money(e.tx.amount)}</span><span className="s">{md(e.tx.date)}, {e.tx.account}</span>
      <Act onClick={() => a.ask({ k: "book", tx: e.tx })} aria-label={`Book it: ${label(e.tx.description)}, ${money(e.tx.amount)}`}>Book it</Act>
      {e.rejected && <span className="e late">The last change was not applied: {stop(e.rejected)}</span>}
    </li>
  );
}

/** Drafts whose email cannot be read here yet: names are off, or the emails are still loading or failed. */
function LockedMails({ list, failed }: { list: (Entry & { kind: "mail" })[]; failed: boolean }) {
  const label = useLabel(), a = useActions();
  return (
    <>
      {!failed && <p className="quiet">{a.namesOn ? "The emails are loading." : "An email shows who it goes to, so you can only read it with names on."}</p>}
      {!a.namesOn && !a.forcedOff && <div className="acts"><Act onClick={a.turnNamesOn}>Turn names on</Act></div>}
      {list.length > 0 && <ul className="wait locked">{list.map((e) => <li key={e.id}><div className="wrow"><span>{label(e.code)}</span><span className="nowrap">{money(e.amount)}</span><span className="t-small wide">Invoice {e.number}, drafted</span></div></li>)}</ul>}
    </>
  );
}

const TITLE: Partial<Record<Group, string>> = {
  visitToday: "Visit today", mails: "Emails to approve", visits: "Visits to invoice", drafts: "Drafts with no email", links: "Calendar visits to link", run: "Payroll run", legs: "Payments", deadlines: "Deadlines",
  kits: "Filing kits", deposits: "Deposits to OK", bank: "Bank lines to book", outside: "To fix outside the app",
};
const HOME: Partial<Record<Group, [WorkScreen, string]>> = {
  visitToday: ["ar", "Invoices"], mails: ["ar", "Invoices"], visits: ["ar", "Invoices"], drafts: ["ar", "Invoices"], links: ["ar", "Invoices"], deposits: ["ar", "Invoices"], payment: ["ar", "Invoices"], goout: ["ar", "Invoices"], visit: ["ar", "Invoices"],
  legs: ["payroll", "Payroll run"], deadlines: ["deadlines", "Due"], first: ["deadlines", "Due"], date: ["deadlines", "Due"], kits: ["kits", "Filing kits"], bank: ["tx", "Books"], hourly: ["tx", "Books"],
};
const MOST = 5; // of one kind on Today; the count still includes the rest
export function capped<T>(list: T[], group: Group, screen: WorkScreen, keep?: T): { shown: T[]; more: number } {
  if (screen !== "today" || !HOME[group] || list.length <= MOST) return { shown: list, more: 0 };
  const shown = list.filter((x, n) => n < MOST || x === keep);
  return { shown, more: list.length - shown.length };
}
export function More({ n, group }: { n: number; group: Group }) {
  const a = useActions(), home = HOME[group];
  return n > 0 && home ? <p className="rest"><button type="button" className="line" onClick={() => a.go(home[0])}>{n} more in {home[1]}</button></p> : null;
}

// Kinds whose items speak for themselves run on without a title, except inside the other person's work on Invoices.
const FLAT: readonly Group[] = ["visitToday", "mails", "visits", "drafts", "run", "legs", "deadlines", "kits"];

export function NeedsList({ v, lead, screen, current }: { v: View; lead?: Entry; screen: WorkScreen; current?: string }) {
  const fenced = useContext(Fenced);
  const flat = (g: Group, list: Entry[]) => (screen === "ar" ? !fenced && g === "visitToday" : FLAT.includes(g)) && !list.some((e) => e.kind === "mail" && !e.item);
  const groups = [...new Set([...v.needs.map((e) => e.group), ...v.failures.map((f) => f.group)])];
  const item = (e: Entry) => <Item key={e.id} e={e} lead={e === lead} screen={screen} current={!!current && e.kind === "mail" && e.number === current} />;
  return <>{groups.map((g, at) => {
    const list = v.needs.filter((e) => e.group === g), fails = v.failures.filter((f) => f.group === g);
    const { shown, more } = capped(list, g, screen, lead);
    const failed = fails.map((f: Failure) => <p key={f.id} className="late failed" role="status">{f.text}</p>);
    if (flat(g, list) && !fails.length) return <div key={g} className="run" data-at={g}>{shown.map(item)}<More n={more} group={g} /></div>;
    const first = at === 0 && !fails.length && !!lead && shown[0] === lead && !!TITLE[g]; // the lead stands alone; the rest of its kind follows
    const rest = first ? shown.slice(1) : shown, title = first ? `More ${TITLE[g]!.toLowerCase().replace(" ok", " OK")}` : TITLE[g];
    const locked = list.filter((e): e is Entry & { kind: "mail" } => e.kind === "mail" && !e.item);
    return (
      <div key={g} className="kindred" data-at={g}>
        {first && item(shown[0])}
        {(rest.length > 0 || fails.length > 0) && (
          <div className="group">
            <h3 className="t-group"><span>{title}</span>{g !== "outside" && rest.length > 0 && <span className="quiet">{list.length - (first ? 1 : 0)}</span>}</h3>
            {failed}
            {locked.length > 0 ? <LockedMails list={locked} failed={fails.length > 0} />
              : g === "outside" ? <ul className="wait">{rest.map((e) => <FixRow key={e.id} e={e} />)}</ul>
              : g === "bank" ? <ul className="wait">{rest.map((e) => e.kind === "bank" && <BankRow key={e.id} e={e} />)}</ul>
              : rest.map(item)}
            <More n={more} group={g} />
          </div>
        )}
      </div>
    );
  })}</>;
}
