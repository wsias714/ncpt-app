// Line items and PDF links for DRAFT invoices (`App Invoice Detail`, codes only).
// Read on its own like App Upcoming: a missing tab returns an empty map.
import { text, toNumber, type Grid } from "./parse.ts";

export const INVOICE_DETAIL_TAB = "App Invoice Detail";
export const INVOICE_DETAIL_HEAD = ["Number", "Lines", "PDF", "Delivery"] as const;

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceDetail {
  number: string;
  lines: InvoiceLine[];
  pdf: string;
  delivery: string; // how it went out, in words; "" on an older grid
}

/** The few words a list row has room for: no date, no "method not recorded". */
export const deliveryShort = (s: string): string => s.replace(/ \d{1,2}\/\d{1,2}$/, "").replace(/, method not recorded$/, "");

export function parseInvoiceDetail(grid: Grid): Map<string, InvoiceDetail> {
  const out = new Map<string, InvoiceDetail>();
  if (grid.length < 2) return out;
  const head = grid[0].map((h) => text(h));
  const at = (name: string, fallback: number) => (head.indexOf(name) >= 0 ? head.indexOf(name) : fallback);
  const cNum = at("Number", 0);
  const cLines = at("Lines", 1);
  const cPdf = at("PDF", 2);
  const cDelivery = at("Delivery", 3);
  for (const r of grid.slice(1)) {
    const number = text(r[cNum]);
    if (!number) continue;
    let lines: InvoiceLine[] = [];
    const raw = text(r[cLines]);
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          lines = parsed
            .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
            .map((x) => ({
              description: text(x.description) || "Service",
              quantity: toNumber(x.quantity) ?? 0,
              unitPrice: toNumber(x.unit_price) ?? 0,
            }));
        }
      } catch {
        lines = [];
      }
    }
    out.set(number, { number, lines, pdf: text(r[cPdf]), delivery: text(r[cDelivery]) });
  }
  return out;
}
