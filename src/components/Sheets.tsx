// Every question the app asks before it records anything: one sheet per kind of request. The button says the same words
// as the one that opened it, except Approve and send, which becomes Send now.
import { useState, type ReactNode } from "react";
import type { CheckOff } from "../lib/filings.ts";
import { mileageNote } from "../lib/mileage.ts";
import { linkPayload } from "../lib/links.ts";
import { BLANK_CLIENT, newClientProblem, type NewClient } from "../lib/newClient.ts";
import type { MarkAction } from "../lib/outbox.ts";
import { accountPickerOrder, approveQuestion, decisionProblem, IGNORE, isPending, money, NEW_PREFIX, rejection, type Account, type Tx } from "../lib/parse.ts";
import type { PayrollRun, RunAmount } from "../lib/payroll.ts";
import { bankWords, bookingTarget, doubtWords, lineItems, stop } from "../lib/say.ts";
import { billingLabel, confirmText, dayShort, isMonthly, md, missingNote, timeRange, type UpcomingRow } from "../lib/upcoming.ts";
import { handOver } from "../lib/work.ts";
import type { Deadline } from "../lib/deadlines.ts";
import { useActions, type Ask } from "./actions.ts";

import { useLabel } from "./NamesContext.tsx";
import { Alternatives, matchTitle } from "./Needs.tsx";
import { Sheet } from "./Sheet.tsx";
import { Sum } from "./ui.tsx";

/** "12/28", or the date as the script wrote it. */
const dueDay = (i: { due: string }): string => (/^\d{4}-/.test(i.due) ? md(i.due) : i.due);

const Q = ({ children }: { children: ReactNode }) => <p className="quiet">{children}</p>;

const MARK: Record<MarkAction, { cta: string; ask: (n: string, amt: string) => string; help: string; danger?: boolean }> = {
  MARK_ISSUED: { cta: "Handed it over", ask: (n, a) => `Handed invoice ${n} (${a}) over at the visit?`, help: "It is marked issued and counts as owed. Nothing is emailed." },
  MARK_SENT: { cta: "Emailed outside the app", ask: (n, a) => `Emailed invoice ${n} (${a}) outside the app?`, help: "It is marked sent and counts as owed. Nothing is emailed." },
  EMAIL_DRAFT: { cta: "Draft email", ask: (n, a) => `Make an email draft for invoice ${n} (${a})?`, help: "Makes a Gmail draft with the PDF attached. Nothing is sent until you approve it." },
  VOID: { cta: "Void this invoice", ask: (n, a) => `Void invoice ${n} (${a})?`, help: "Only for an invoice that was never delivered. It stays on file as void and never counts as income. The app cannot undo this.", danger: true },
};
// The amounts a person approves, in the order they read them.
const CONFIRM_KEYS = ["gross", "fed_pit", "ca_pit", "sdi", "deferral", "match", "cash", "correction", "eftps", "edd"];

export interface SheetsProps {
  ask: Ask; accounts: Account[]; onClose: () => void;
  onRequest: (a: Exclude<Ask, { k: "book" | "check" | "link" | "unlink" | "drop" | "newClient" }>) => Promise<void>;
  onNewClient: (c: NewClient) => Promise<void>;
  onLink: (action: "LINK" | "SKIP" | "PROSPECT" | "DROP" | "UNLINK", key: string, payload: string) => Promise<void>;
  onCheckOff: (d: Deadline, mark: CheckOff, note: string) => Promise<void>;
  onBook: (tx: Tx, account: string, note: string) => Promise<void>;
}

export function Sheets({ ask, accounts, onClose, onRequest, onCheckOff, onBook, onLink, onNewClient }: SheetsProps) {
  const label = useLabel(), a = useActions();
  if (ask.k === "book") return <BookSheet tx={ask.tx} accounts={accounts} onSave={(account, note) => onBook(ask.tx, account, note)} onClose={onClose} />;
  if (ask.k === "check") return <CheckSheet d={ask.deadline} mark={ask.mark} onSave={(note) => onCheckOff(ask.deadline, ask.mark, note)} onClose={onClose} />;
  if (ask.k === "link") return <LinkSheet row={ask.row} onSave={(action, payload) => onLink(action, ask.row.key, payload)} onClose={onClose} />;
  if (ask.k === "unlink") {
    const l = ask.link;
    return (
      <Sheet title={l.code ? label(l.code) : "Not a visit"} cta="Undo" tone="record" onGo={() => onLink("UNLINK", l.key, "")} onClose={onClose}>
        <p>Undo this for {dayShort(l.start)}, {timeRange(l.start, l.end)}?</p>
        <Q>{l.kind === "LINK" ? "The visit goes back to the list to link. A billing setup this link made is switched off."
          : l.kind === "PROSPECT" ? "The call goes back to the list to link." : "The entry goes back to the list to link."}</Q>
      </Sheet>
    );
  }
  if (ask.k === "newClient") return <NewClientSheet onSave={onNewClient} onClose={onClose} />;
  if (ask.k === "drop") {
    return (
      <Sheet title={label(ask.code)} cta="Archive" tone="record" onGo={() => onLink("DROP", ask.code, "")} onClose={onClose}>
        <p>Archive this prospect?</p>
        <Q>They stay on the client sheet. Nothing is billed or deleted. If they book later, link that visit to them and billing starts.</Q>
      </Sheet>
    );
  }
  const p = { onClose, onGo: () => onRequest(ask) };
  switch (ask.k) {
    case "create": {
      const r = ask.row, miles = mileageNote(a.mileage?.get(r.key));
      return (
        <Sheet title={label(r.code)} cta="Create invoice" {...p}>
          <p>{confirmText(r)}</p>
          {missingNote(r) && <p className="late">{isMonthly(r) ? "Some visits this month have no visit note yet." : "There is no visit note for this visit yet."} Bill only if the visit happened as booked.</p>}
          <Q>Billing: {billingLabel(r.billing)}. {miles && miles + ". "}{handOver(r)
            ? "This drafts the invoice. Nothing is emailed: give it to them, then tap Handed it over."
            : "This drafts the invoice and its email. Nothing is sent until you approve it."}</Q>
        </Sheet>
      );
    }
    case "send": {
      const i = ask.item;
      return (
        <Sheet title={label(i.code)} cta="Send now" {...p}>
          <p>Send invoice {i.number} to <b>{i.to}</b>{i.cc && <>, with a copy to <b>{i.cc}</b></>}?</p>
          <p className="quiet">Subject: {i.subject}</p>
          <div className="ledger">
            {lineItems(i.lines).map((l, n) => <Sum key={n} label={l.what} value={l.how} />)}
            <Sum label={`Total${i.due ? `, due ${dueDay(i)}` : ""}`} value={money(i.total)} cls="sum" />
          </div>
          <Q>This emails it from the NCPT account and cannot be undone.</Q>
        </Sheet>
      );
    }
    case "closeout": return (
      <Sheet title={label(ask.item.code)} cta="Close without emailing" {...p}>
        <p>Close invoice {ask.item.number} for {money(ask.item.total)} without emailing it?</p>
        <Q>It counts as issued and waits for the deposit to match. The email draft is discarded.</Q>
      </Sheet>
    );
    case "mark": {
      const m = MARK[ask.action];
      return <Sheet title={label(ask.invoice.code)} cta={m.cta} tone={m.danger ? "danger" : "record"} {...p}><p>{m.ask(ask.invoice.number, money(ask.invoice.amount))}</p><Q>{m.help}</Q></Sheet>;
    }
    case "match": {
      const m = ask.match, title = m.code ? label(m.code) : matchTitle(m);
      if (ask.choice === "REJECT") return <Sheet title={title} cta="Not this one" {...p}><p>Not a match for the {money(m.amount)} deposit?</p><Q>It will propose the next best one.</Q></Sheet>;
      return (
        <Sheet title={title} cta="Approve" {...p}>
          <p>{approveQuestion(m)}</p>
          {(m.confidence !== "high" || m.variance) && <p className="late">{doubtWords(m)}</p>}
          {m.confidence !== "high" && m.alternatives.length > 0 && <p><Alternatives m={m} /></p>}
        </Sheet>
      );
    }
    case "run": return <RunSheet run={ask.run} approve={ask.action === "APPROVE"} {...p} />;
  }
}

function RunSheet({ run, approve, ...p }: { run: PayrollRun; approve: boolean; onClose: () => void; onGo: () => Promise<void> }) {
  if (!approve) {
    return <Sheet title={`Revoke the approval for ${run.ref}?`} cta="Revoke approval" tone="record" {...p}><Q>Payments, filings and portal sign-ins stay manual. This only records it in the sheet.</Q></Sheet>;
  }
  const rows = CONFIRM_KEYS.map((k) => run.amounts.find((x) => x.key === k)).filter((x): x is RunAmount => !!x);
  return (
    <Sheet title={`Approve the ${run.ref} run?`} cta={run.approval === "stale" ? "Approve again" : "Approve run"} {...p}>
      <Q>You are approving these exact amounts. If any figure changes later, you approve again.</Q>
      <div className="ledger">{rows.map((x) => <Sum key={x.key} label={x.label} value={x.amount === null ? "n/a" : money(x.amount)} />)}</div>
      <p>Payments, filings and portal sign-ins stay manual. This only records your approval.</p>
    </Sheet>
  );
}

function CheckSheet({ d, mark, onSave, onClose }: { d: Deadline; mark: CheckOff; onSave: (note: string) => Promise<void>; onClose: () => void }) {
  const [note, setNote] = useState("");
  return (
    <Sheet title={d.title} cta={mark === "Done" ? "Mark done" : "Not needed"} tone="record" onGo={() => onSave(note)} onClose={onClose}>
      <p>Mark it {mark === "Done" ? "done" : "not needed"}, for {d.period}?</p>
      <Q>This takes it off the list. The app files and pays nothing.</Q>
      <label className="field">Note, optional. No patient names<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
    </Sheet>
  );
}

const NOT_A_VISIT = "skip";

/** Who was an unlinked calendar event: a client (with a price, if they have none yet), or not a visit at all. */
function LinkSheet({ row, onSave, onClose }: { row: UpcomingRow; onSave: (action: "LINK" | "SKIP" | "PROSPECT", payload: string) => Promise<void>; onClose: () => void }) {
  const label = useLabel(), a = useActions();
  // A prospect's price is only a quote: it starts in the box and can be changed when they book.
  const quoteFor = (code: string) => { const c = a.clients.find((x) => x.code === code); return c?.prospect && c.price !== null ? String(c.price) : ""; };
  const [who, setWho] = useState(row.code);
  const [was, setWas] = useState<"visit" | "call">("visit");
  const [price, setPrice] = useState(() => quoteFor(row.code));
  const client = a.clients.find((c) => c.code === who), call = !!client && was === "call", amount = Number(price);
  const needsPrice = !!client && !call && (client.price === null || client.prospect);
  const byName = a.clients.filter((c) => c.code !== row.code).sort((x, y) => label(x.code).localeCompare(label(y.code), undefined, { numeric: true }));
  const why = !who ? "Choose who it was." : needsPrice && !(amount > 0 && amount < 10000) ? "Enter the price per hour." : "";
  const save = () => (who === NOT_A_VISIT ? onSave("SKIP", row.fingerprint)
    : call ? onSave("PROSPECT", linkPayload(row.fingerprint, who, null))
    : onSave("LINK", linkPayload(row.fingerprint, who, needsPrice ? amount : null)));
  const option = (code: string) => <option key={code} value={code}>{label(code)}</option>;
  const group = (name: string, list: typeof byName) => list.length > 0 && <optgroup label={name}>{list.map((c) => option(c.code))}</optgroup>;
  return (
    <Sheet title="Who was this?" cta="Save" disabled={!!why} why={why} onGo={save} onClose={onClose}>
      <p>{dayShort(row.start)}, {timeRange(row.start, row.end)}. {row.note && stop(row.note)}</p>
      {!a.namesOn && !a.forcedOff && <p className="quiet">Clients show as codes. <button type="button" className="line" onClick={a.turnNamesOn}>Turn names on</button></p>}
      <label className="field">Client
        <select value={who} onChange={(e) => { setWho(e.target.value); setPrice(quoteFor(e.target.value)); }}>
          <option value="">Choose</option>
          <option value={NOT_A_VISIT}>Not a visit (nothing to bill)</option>
          {row.code && <optgroup label="Suggested from the calendar title">{option(row.code)}</optgroup>}
          {group("Prospects", byName.filter((c) => c.prospect))}
          {group("Already set up to bill", byName.filter((c) => !c.prospect && c.price !== null))}
          {group("Everyone else", byName.filter((c) => !c.prospect && c.price === null))}
        </select>
      </label>
      {!who && <p className="quiet">Someone new who is not listed? <button type="button" className="line" onClick={() => a.ask({ k: "newClient" })}>Add a new client</button></p>}
      {client && (
        <label className="field">What was it?
          <select value={was} onChange={(e) => setWas(e.target.value === "call" ? "call" : "visit")}>
            <option value="visit">A visit to bill</option>
            <option value="call">A prospect call, not a client yet</option>
          </select>
        </label>
      )}
      {needsPrice && (
        <label className="field">{client?.price === null ? "Price per hour. They have none yet" : "Price per hour. Check what you quoted"}
          <input type="number" inputMode="decimal" min="1" max="9999" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      )}
      <Q>{who === NOT_A_VISIT ? "Every entry with this calendar title is left out. You can undo it."
        : call ? "Nothing is billed for this call. They go on the Prospects list until you link their first visit. You can undo it."
        : "Every visit with this calendar title goes to them, and you can undo it. Nothing is emailed. A visit that ended in the last day and a half is drafted by itself."}</Q>
    </Sheet>
  );
}

/** A new client or prospect, saved to the client sheet in Julie's Google account. */
function NewClientSheet({ onSave, onClose }: { onSave: (c: NewClient) => Promise<void>; onClose: () => void }) {
  const [c, setC] = useState<NewClient>(BLANK_CLIENT);
  const why = newClientProblem(c), prospect = c.stage === "Prospect";
  const set = <K extends keyof NewClient>(k: K) => (e: { target: { value: string } }) => setC((now) => ({ ...now, [k]: e.target.value as NewClient[K] }));
  const input = (k: keyof NewClient, text: string, type = "text", extra: Record<string, string> = {}) => (
    <label className="field">{text}<input type={type} autoComplete="off" value={c[k]} onChange={set(k)} {...extra} /></label>
  );
  const pick = (k: keyof NewClient, text: string, options: [string, string][]) => (
    <label className="field">{text}<select value={c[k]} onChange={set(k)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <Sheet title="New client" cta="Save" disabled={!!why} why={why} onGo={() => onSave(c)} onClose={onClose}>
      {input("first", "First name")}
      {input("last", "Last name")}
      {pick("stage", "Are they a client yet?", [["Client", "Yes"], ["Prospect", "Not yet: a prospect"]])}
      {pick("billing", "Billing", [["Per visit", "Each visit"], ["Monthly", "Once a month"]])}
      {input("price", prospect ? "Price quoted, if any" : "Price", "number", { inputMode: "decimal", min: "1", max: "9999" })}
      {pick("per", "The price is per", [["Hour", "Hour"], ["Visit", "Visit"]])}
      {pick("invoiceBy", "Invoice", [["Hand", "Handed over at the visit"], ["Email", "By email, after you approve it"]])}
      {input("email", c.invoiceBy === "Email" ? "Email" : "Email, if you have it", "email")}
      {input("phone", "Phone", "tel")}
      {input("address", prospect ? "Home address, if you have it" : "Home address")}
      <Q>This makes their folder and a row on the client sheet. Change anything later on that sheet. Nothing is sent to them.</Q>
    </Sheet>
  );
}

function BookSheet({ tx, accounts, onSave, onClose }: { tx: Tx; accounts: Account[]; onSave: (account: string, note: string) => Promise<void>; onClose: () => void }) {
  const label = useLabel(), a = useActions();
  const latest = a.latest.get(tx.entry), start = latest?.account ?? tx.code;
  const [account, setAccount] = useState(start.toUpperCase() === IGNORE ? IGNORE : start);
  const [note, setNote] = useState("");
  const ignoring = account === IGNORE, adding = account.startsWith(NEW_PREFIX), problem = decisionProblem(account, note);
  const rejected = rejection(tx, a.latest), pending = isPending(tx, a.latest);
  const ordered = accountPickerOrder(accounts);
  const groups: [string, Account[]][] = [
    ["Income", ordered.filter((x) => x.type === "income")],
    ["Expense", ordered.filter((x) => x.type === "expense")],
    ["Other", ordered.filter((x) => x.type !== "income" && x.type !== "expense")],
  ];
  const now = !tx.code ? "Not booked" : `Booked to ${label(bankWords(tx, new Map(), a.accountNames).text)}`;
  return (
    <Sheet title={label(tx.description) || "(no description)"} back={tx.locked ? "Close" : "Cancel"} onClose={onClose}
      {...(tx.locked ? {} : { cta: "Save", disabled: !!problem, why: problem ? stop(problem) : "", onGo: () => onSave(account, note) })}>
      <p className="t-name">{money(tx.amount)}</p>
      <p className="quiet tight">{md(tx.date)}, {tx.account}. {stop(now)}{pending && latest ? ` Pending: ${bookingTarget(latest.account, a.accountNames)}.` : ""}</p>
      {rejected && <p className="late">The last change was not applied: {stop(rejected)}</p>}
      {tx.locked ? <p className="late">Closed month: ask Wade to unlock.</p> : (
        <>
          <label className="field">Book to
            <select value={adding ? NEW_PREFIX : account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Choose an account</option>
              <option value={NEW_PREFIX}>+ New expense category</option>
              <optgroup label="Keep out of the books"><option value={IGNORE}>Ignore this line</option></optgroup>
              {groups.map(([title, list]) => list.length > 0 && (
                <optgroup key={title} label={title}>{list.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</optgroup>
              ))}
            </select>
          </label>
          {adding && (
            <label className="field">New category name
              <input value={account.slice(NEW_PREFIX.length)} onChange={(e) => setAccount(NEW_PREFIX + e.target.value)} maxLength={40} placeholder="Example: Office furniture" />
            </label>
          )}
          <label className="field">{ignoring ? "Why ignore it? Required" : "Note, optional"}
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} aria-required={ignoring} />
          </label>
          {ignoring && <p className="t-small quiet">Do not type a name. Example: moved between our own accounts. An ignored line stays out of the books and shows as a reconciling item on the bank rec.</p>}
          <p className="t-small quiet">Applies at the next hourly update.</p>
        </>
      )}
    </Sheet>
  );
}
