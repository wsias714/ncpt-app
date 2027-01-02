import { describe, expect, it } from "vitest";
import { INVOICE_DETAIL_HEAD, parseInvoiceDetail } from "./invoiceDetail.ts";

describe("parseInvoiceDetail", () => {
  it("parses compact JSON lines and PDF links by invoice number", () => {
    const grid = [
      [...INVOICE_DETAIL_HEAD],
      ["9199", JSON.stringify([{ description: "Physical therapy session", quantity: 1, unit_price: 200 }]), "https://example.com/9199.pdf"],
      [9101, JSON.stringify([{ description: "Service", quantity: 1.5, unit_price: 200 }]), ""],
    ];
    const map = parseInvoiceDetail(grid);
    expect(map.get("9199")).toEqual({
      delivery: "",
      number: "9199",
      lines: [{ description: "Physical therapy session", quantity: 1, unitPrice: 200 }],
      pdf: "https://example.com/9199.pdf",
    });
    expect(map.get("9101")?.lines).toEqual([{ description: "Service", quantity: 1.5, unitPrice: 200 }]);
  });

  it("returns empty map for missing tab or unreadable JSON", () => {
    expect(parseInvoiceDetail([]).size).toBe(0);
    const map = parseInvoiceDetail([[...INVOICE_DETAIL_HEAD], ["9200", "{bad", "https://example.com/9200.pdf"]]);
    expect(map.get("9200")).toEqual({ number: "9200", lines: [], pdf: "https://example.com/9200.pdf", delivery: "" });
  });
});
