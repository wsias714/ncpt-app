// One invoice email, exactly as it will go out: recipient, Cc, subject, PDF and the whole body. The send button comes
// after the email on purpose. Approve stays off until the draft has a recipient, a PDF and a fingerprint.
import { useContext } from "react";
import { canApprove, cardState, type OutboxItem } from "../lib/outbox.ts";
import { money } from "../lib/parse.ts";
import { lineItems } from "../lib/say.ts";
import { isMonthly, md } from "../lib/upcoming.ts";
import type { EntryOf } from "../lib/work.ts";
import { useActions } from "./actions.ts";
import { InvoicePaper } from "./InvoicePaper.tsx";
import { useLabel } from "./NamesContext.tsx";
import { mailProblem, MonthNotes, NoteLinks, NoteSay } from "./Needs.tsx";
import { Act, Fenced } from "./ui.tsx";

/** "12/28", or the date as the script wrote it. */
export const dueDay = (i: OutboxItem): string => (/^\d{4}-/.test(i.due) ? md(i.due) : i.due);

export function MailPreview({ e, item: i, onBack }: { e: EntryOf<"mail">; item: OutboxItem; onBack: () => void }) {
  const label = useLabel(), a = useActions(), hers = useContext(Fenced);
  const lines = lineItems(i.lines), v = e.visit, problem = mailProblem(i);
  const detailLines = a.invoiceDetail.get(i.number)?.lines ?? [];
  // Same rule as always: only what `canApprove` allows, and never twice for one request.
  const state = cardState(e.state === "sending" ? "SEND" : e.state === "closing" ? "CLOSE_OUT" : undefined);
  return (
    <article className="preview" aria-label={`Email for invoice ${i.number}`}>
      <button type="button" className="back" onClick={onBack}>All invoices</button>
      {hers && <p className="quiet">For Julie</p>}
      <h1 className={"t-lead" + (label(i.code).length > 28 ? " long" : "")}>{label(i.code)}</h1>
      <div className="amt">{money(i.total)}</div>
      <p className="say">
        Invoice {i.number}{i.due && `, due ${dueDay(i)}`}. {lines.map((l) => [l.what, l.how].filter(Boolean).join(", ")).join("; ")}{lines.length > 0 && "."}
        {v && !isMonthly(v) && v.visitNotes.length > 0 && <><br /><NoteSay notes={v.visitNotes} address /></>}
        {!v?.visitNotes.length && <><br />No visit check for this invoice.</>}
      </p>
      {e.state === "retry" && <p className="late">Your last request for this invoice did not go through. Check the email below and try again.</p>}
      {e.state === "cancelled" && <p className="quiet">Send cancelled. Nothing was emailed.</p>}
      {v && isMonthly(v) && v.visitNotes.length > 0 ? <MonthNotes notes={v.visitNotes} code={i.code} /> : v && <div className="acts"><NoteLinks notes={v.visitNotes} /></div>}
      {detailLines.length > 0 && (
        <InvoicePaper
          number={i.number}
          date={i.date}
          due={i.due}
          billTo={label(i.code)}
          total={i.total}
          lines={detailLines}
        />
      )}
      <h2 className="t-group after">Email</h2>
      <div className="letter">
        <dl>
          <dt>To</dt><dd>{i.to || <span className="late">No recipient on the draft</span>}</dd>
          {i.cc && <><dt>Cc</dt><dd>{i.cc}</dd></>}
          <dt>Subject</dt><dd>{i.subject}</dd>
          <dt>Attached</dt><dd>{i.pdf ? <a href={i.pdf} target="_blank" rel="noopener noreferrer">{i.attachment || "invoice PDF"}</a> : i.attachment || <span className="late">No PDF</span>}</dd>
        </dl>
        <div className="body">{i.body}</div>
      </div>
      <div className="send">
        <Act kind="solid" disabled={!canApprove(i) || state.approveDisabled} onClick={() => a.ask({ k: "send", item: i })}>Approve and send</Act>
        {problem && <p className="late">{problem}</p>}
      </div>
      <div className="apart">
        <p className="t-small quiet">Paying in person instead?</p>
        <Act kind="line" onClick={() => a.ask({ k: "closeout", item: i })}>Close without emailing</Act>
      </div>
    </article>
  );
}
