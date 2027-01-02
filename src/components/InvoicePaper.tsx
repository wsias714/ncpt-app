// Looks like a paper invoice: white page, thin border, header, Bill to, line items table, large total.
import type { InvoiceLine } from "../lib/invoiceDetail.ts";
import { money } from "../lib/parse.ts";
import { md } from "../lib/upcoming.ts";

const fmtDate = (s: string): string => (/^\d{4}-\d{2}-\d{2}/.test(s) ? md(s.slice(0, 10)) : s);

export function InvoicePaper({
  number,
  date,
  due,
  billTo,
  total,
  lines,
}: {
  number: string;
  date: string;
  due: string;
  billTo: string;
  total: number;
  lines: InvoiceLine[];
}) {
  return (
    <section className="paper-invoice" aria-label={`Invoice ${number}`}>
      <header className="pi-head">
        <div>
          <p className="pi-brand">Newport Coast Physical Therapy</p>
          <h2 className="pi-num">Invoice {number}</h2>
        </div>
        <dl className="pi-meta">
          {date && <><dt>Date</dt><dd>{fmtDate(date)}</dd></>}
          {due && <><dt>Due</dt><dd>{fmtDate(due)}</dd></>}
        </dl>
      </header>
      <div className="pi-billto">
        <span className="pi-label">Bill to</span>
        <p className="pi-client">{billTo}</p>
      </div>
      {lines.length > 0 ? (
        <table className="pi-table">
          <thead>
            <tr>
              <th>Description</th>
              <th className="num">Qty</th>
              <th className="num">Rate</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, idx) => (
              <tr key={idx}>
                <td>{l.description || "Service"}</td>
                <td className="num">{l.quantity}</td>
                <td className="num">{money(l.unitPrice)}</td>
                <td className="num">{money(l.quantity * l.unitPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="quiet pi-empty">Lines are not here yet</p>
      )}
      <div className="pi-total">
        <span>Total</span>
        <strong>{money(total)}</strong>
      </div>
    </section>
  );
}
