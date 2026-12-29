import { useState } from "react";
import { mileageNote, type MileageVisit } from "../lib/mileage.ts";
import { notDone } from "../lib/outbox.ts";
import { money } from "../lib/parse.ts";
import {
  billingLabel, blockedReason, canCreate, confirmText, isMonthly, missingNote, noteMissing, soFar, todoList, unlinkedLine, whenText,
  type UpcomingRow, type UpState,
} from "../lib/upcoming.ts";
import { ConfirmSheet } from "./ConfirmSheet.tsx";
import { VisitNotes } from "./VisitNotes.tsx";
import { useLabel } from "./NamesContext.tsx";

const STATE_WORD: Record<UpState, string> = {
  UPCOMING: "upcoming", READY: "ready to bill", WAVE: "Wave", DRAFTED: "drafted", SENT: "sent", ISSUED: "issued", PAID: "paid", UNLINKED: "",
};
const STATE_CLASS: Record<UpState, string> = {
  UPCOMING: "", READY: "ready", WAVE: "", DRAFTED: "month", SENT: "later", ISSUED: "later", PAID: "done", UNLINKED: "",
};

// Billing that never emails: the draft shows up under Needs attention for Mark issued, not under Ready to send.
const handOver = (r: UpcomingRow) => r.billing === "at_visit" || r.billing === "none";

function Item({ r, dated, requested, failed, onCreate, mileage }: { r: UpcomingRow; dated: boolean; requested: boolean; failed: boolean; onCreate: (r: UpcomingRow) => void; mileage?: MileageVisit }) {
  const label = useLabel();
  const wave = r.state === "WAVE";
  const reason = blockedReason(r);
  const unnoted = r.state === "READY" && r.visitNotes.some(noteMissing);   // still billable, but not offered as ready
  const when = isMonthly(r) ? soFar(r) : whenText(r, dated);
  // The script's note repeats the "so far" figures for a month; show only what it adds after the "ready" part.
  const scriptNote = isMonthly(r) ? r.note.replace(/^.*?ready [\d/]+;?\s*/i, "") : r.note;
  // the per-visit lines below say the same thing better
  const note = r.visitNotes.length ? scriptNote.split("; ").filter((p) => !/no visit note yet|without a visit note/i.test(p)).join("; ") : scriptNote;
  return (
    <li className={"todo" + (wave ? " muted" : "")}>
      <div className="row">
        <div className="grow">
          <strong>{label(r.code)}</strong>
          <div className="sub">{when}{when ? " - " : ""}{billingLabel(r.billing)}</div>
          {note && !wave && <div className={"sub" + (!r.visitNotes.length && missingNote(r) ? " amber" : "")}>{note}</div>}
        </div>
        <div className="right">
          <div className="amt">{r.amount === null ? "" : money(r.amount)}</div>
          {STATE_WORD[r.state] && <span className={"dchip " + (unnoted ? "month" : STATE_CLASS[r.state])}>{unnoted ? "note missing" : STATE_WORD[r.state]}</span>}
        </div>
      </div>
      <VisitNotes notes={r.visitNotes} code={r.code} monthly={isMonthly(r)} />
      {failed && <p className="warn small">The last request for this invoice did not go through. Try again.</p>}
      {wave ? (
        <div className="sub">Bill in Wave (before the app's start date).</div>
      ) : requested ? (
        <p className="ok small">Requested; {handOver(r)
          ? "the draft is made within a minute and shows under Needs attention within about 15 minutes (Mark issued once handed over), tap Refresh."
          : "the preview appears under Ready to send in about a minute, tap Refresh."}</p>
      ) : r.state === "READY" || r.state === "UPCOMING" ? (
        <div className="todoact">
          {canCreate(r)
            ? <button className={"btn sm" + (unnoted ? " outline" : "")} onClick={() => onCreate(r)}>Create invoice</button>
            : reason && <span className="sub">{reason[0].toUpperCase() + reason.slice(1)}</span>}
          {mileageNote(mileage) && <span className={"sub" + (mileage?.miles === null ? " amber" : "")}>{mileageNote(mileage)}</span>}
        </div>
      ) : (
        reason && <div className="sub">{reason[0].toUpperCase() + reason.slice(1)}</div>
      )}
    </li>
  );
}

interface Props {
  rows: UpcomingRow[] | null; // null: could not load
  today: string; // Pacific
  requested: ReadonlySet<string>; // App Upcoming keys asked for this session
  askedAt?: ReadonlyMap<string, number>; // when, by key
  onCreate: (r: UpcomingRow) => Promise<void>;
  mileage?: ReadonlyMap<string, MileageVisit>; // App Mileage, by App Upcoming key: creating the invoice confirms the miles
}

// To do, next 7 days (App Upcoming). Codes only, so it works with names off.
export function UpcomingList({ rows, today, requested: asked, askedAt, onCreate, mileage }: Props) {
  const failed = new Set((rows ?? []).filter((r) => asked.has(r.key) && r.state === "READY" && notDone(askedAt?.get(r.key), r.published)).map((r) => r.key));
  const requested = new Set([...asked].filter((k) => !failed.has(k)));
  const label = useLabel();
  const [confirm, setConfirm] = useState<UpcomingRow | null>(null);
  const list = todoList(rows ?? [], today);
  const open = list.groups.reduce((a, g) => a + g.rows.filter((r) => canCreate(r) && !requested.has(r.key)).length, 0);
  return (
    <>
      <h3>To do, next 7 days {open > 0 && <span className="muted">{open} ready to bill</span>}</h3>
      {rows === null && <p className="warn">The to-do list could not load. Tap Refresh to try again.</p>}
      {rows !== null && list.groups.length === 0 && (
        <p className="muted">Nothing expected in the next 7 days{rows.length === 0 ? " (the invoice script has not published the list yet)" : ""}.</p>
      )}
      {list.groups.map((g) => (
        <div key={g.key} className="dayg">
          <h4>{g.label}</h4>
          <ul className="list">
            {g.rows.map((r) => <Item key={r.key} r={r} dated={g.key === "earlier"} requested={requested.has(r.key)} failed={failed.has(r.key)} onCreate={setConfirm} mileage={mileage?.get(r.key)} />)}
          </ul>
        </div>
      ))}
      {list.unlinked > 0 && <p className="sub">{unlinkedLine(list.unlinked)}. Add the calendar title to the customer, or wait for a visit note.</p>}
      {confirm && (
        <ConfirmSheet title={label(confirm.code)} confirmLabel="Create invoice" onConfirm={() => onCreate(confirm)} onClose={() => setConfirm(null)}>
          <p><strong>{confirmText(confirm)}</strong></p>
          <p className="sub">Billing: {billingLabel(confirm.billing)}</p>
          {mileageNote(mileage?.get(confirm.key)).startsWith("Mileage ") && !mileageNote(mileage?.get(confirm.key)).startsWith("Mileage:") &&
            <p className="sub">{mileageNote(mileage?.get(confirm.key))}.</p>}
          {missingNote(confirm) && (
            <p className="warn">{isMonthly(confirm) ? "Some visits this month have no visit note yet." : "There is no visit note for this visit yet."} Bill only if the visit happened as booked.</p>
          )}
          <p className="sub">{handOver(confirm)
            ? "This drafts the invoice. Nothing is emailed: hand it over, then Mark issued under Needs attention."
            : "This drafts the invoice and its email. Nothing is sent until you approve it under Ready to send."}</p>
        </ConfirmSheet>
      )}
    </>
  );
}
