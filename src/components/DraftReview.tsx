// Review view for a no-email draft invoice: InvoicePaper first, then one line, actions, and quiet links.
import type { EntryOf } from "../lib/work.ts";
import { useActions } from "./actions.ts";
import { InvoicePaper } from "./InvoicePaper.tsx";
import { useLabel } from "./NamesContext.tsx";
import { Act } from "./ui.tsx";

export function DraftReview({ e, onBack }: { e: EntryOf<"draft">; onBack: () => void }) {
  const a = useActions(), label = useLabel();
  const i = e.invoice;
  const detail = a.invoiceDetail.get(i.number);
  const lines = detail?.lines ?? [];
  const pdf = detail?.pdf || e.visit?.pdf || "";

  return (
    <article className="preview" aria-label={`Review invoice ${i.number}`}>
      <button type="button" className="back" onClick={onBack}>All invoices</button>
      {lines.length > 0 ? (
        <InvoicePaper
          number={i.number}
          date={i.invoiceDate}
          due={i.due}
          billTo={label(i.code)}
          total={i.amount}
          lines={lines}
        />
      ) : (
        <p className="quiet after">Lines are not here yet</p>
      )}
      <p className="after">No email on file. The app sends nothing: hand it over or send it yourself.</p>
      <div className="acts">
        <Act kind="outline" onClick={() => a.ask({ k: "mark", invoice: i, action: "MARK_ISSUED" })}>Handed it over</Act>
        <Act kind="outline" onClick={() => a.ask({ k: "mark", invoice: i, action: "MARK_SENT" })}>Sent it another way</Act>
      </div>
      <div className="apart acts far">
        <span>{pdf && <a className="line" href={pdf} target="_blank" rel="noopener noreferrer">Open PDF</a>}</span>
        <Act kind="line" danger onClick={() => a.ask({ k: "mark", invoice: i, action: "VOID" })}>Void this invoice</Act>
      </div>
    </article>
  );
}
