import { describe, expect, it, vi } from "vitest";
import { AuthExpiredError, TABS, appendUrl, approvalsUrl, batchUrl, createReader, decisionRow, filingsUrl, pastYears, sendUrl } from "./sheets.ts";

const ok = (values: unknown[][][]) => ({
  ok: true, status: 200,
  json: async () => ({ valueRanges: values.map((v) => ({ values: v })) }),
});
const empties = () => ok(TABS.map(() => []));

describe("createReader", () => {
  it("fetches once per session and serves the cache", async () => {
    const f = vi.fn(async () => ok(TABS.map((t) => [[t]])));
    const r = createReader(() => "tok", f, "SHEET");
    const first = await r.read();
    await r.read();
    expect(f).toHaveBeenCalledTimes(1);
    expect(first["App Monthly"]).toEqual([["App Monthly"]]);
    await r.read(true);
    expect(f).toHaveBeenCalledTimes(2);
    r.clear();
    await r.read();
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("sends the bearer token, reads the app tabs and never the raw ones", async () => {
    const f = vi.fn(async () => empties());
    await createReader(() => "tok", f, "SHEET").read();
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(url).toBe(batchUrl("SHEET", TABS));
    for (const raw of ["Journal", "Customers", "Payers", "Review"]) expect(url).not.toContain(encodeURIComponent(raw));
    expect(decodeURIComponent(url)).not.toMatch(/ranges=Invoices(&|$)/);
  });
  it("falls back to tab-by-tab when an unpublished tab fails the batch", async () => {
    const f = vi.fn(async (url: string) => {
      if (url.includes("values:batchGet")) return { ok: false, status: 400, json: async () => ({}) };
      if (url.includes("App%20Monthly")) return { ok: false, status: 400, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ values: [["x"]] }) };
    });
    const tabs = await createReader(() => "t", f, "S").read();
    expect(tabs["App Monthly"]).toEqual([]);
    expect(tabs["App Summary"]).toEqual([["x"]]);
  });
  it("a failed read is an error, never an empty tab (only 400 and 404 mean the tab is missing)", async () => {
    const f = (tab: string, status: number) => vi.fn(async (url: string) => (
      url.includes("values:batchGet") ? { ok: false, status: 400, json: async () => ({}) }
        : url.includes(tab) ? { ok: false, status, json: async () => ({}) }
          : { ok: true, status: 200, json: async () => ({ values: [["x"]] }) }));
    await expect(createReader(() => "t", f("App%20Invoices", 429), "S").read()).rejects.toThrow("429");
    await expect(createReader(() => "t", f("App%20Outbox", 503), "S").readOutbox()).rejects.toThrow("503");
    await expect(createReader(() => "t", f("App%20Upcoming", 500), "S").readUpcoming()).rejects.toThrow("500");
    expect(await createReader(() => "t", f("App%20Outbox", 400), "S").readOutbox()).toEqual([]);
    expect(await createReader(() => "t", f("App%20Upcoming", 404), "S").readUpcoming()).toEqual([]);
  });
  it("once P&L turns to 2027, reads the 2026 statement tabs too; before that, never asks for them", async () => {
    const title = (y: string) => [[`Profit & loss ${y} (cash basis), through ${y}-01-15`]];
    expect(pastYears(title("2026"))).toEqual([]);
    expect(pastYears(title("2028"))).toEqual(["2026", "2027"]);
    expect(pastYears([])).toEqual([]);
    const reader = (y: string, pastOk = true) => {
      const f = vi.fn(async (url: string) => (url === batchUrl("S", TABS)
        ? ok(TABS.map((t) => (t === "P&L" ? title(y) : [[t]])))
        : pastOk ? ok([[["pl"]], [["bs"]]]) : { ok: false, status: 400, json: async () => ({}) }));
      return { f, r: createReader(() => "t", f, "S") };
    };
    const dec = reader("2026");
    await dec.r.read();
    expect(dec.f).toHaveBeenCalledTimes(1);
    const jan = await reader("2027").r.read();
    expect([jan["P&L 2026"], jan["Balance Sheet 2026"]]).toEqual([[["pl"]], [["bs"]]]);
    const missing = await reader("2027", false).r.read(); // a problem with the past year never hides the current books
    expect(missing["P&L 2026"]).toEqual([]);
    expect(missing["App Summary"]).toEqual([["App Summary"]]);
  });
  it("signals expired or missing auth", async () => {
    await expect(createReader(() => null, vi.fn(), "S").read()).rejects.toBeInstanceOf(AuthExpiredError);
    const f = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }));
    await expect(createReader(() => "t", f, "S").read()).rejects.toBeInstanceOf(AuthExpiredError);
  });
});

describe("appendDecision", () => {
  it("posts one row to App Decisions only", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const row = decisionRow("bank:t1", "7000", " note ", "Julie", new Date("2030-03-15T10:00:00Z"));
    expect(row).toEqual(["bank:t1", "7000", "note", "Julie", "2030-03-15T10:00:00.000Z"]);
    await createReader(() => "tok", f, "SHEET").appendDecision(row);
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe(appendUrl("SHEET"));
    expect(decodeURIComponent(url)).toContain("App Decisions!A:E:append");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ values: [row] });
  });
  it("throws on failure", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }));
    await expect(createReader(() => "t", f, "S").appendDecision(["a"])).rejects.toThrow("403");
  });
});

describe("payroll approvals and filings", () => {
  it("reads App Payroll and App Kits in the batch, and never the input tabs", () => {
    expect(TABS as readonly string[]).toEqual(expect.arrayContaining(["App Payroll", "App Kits"]));
    expect(TABS as readonly string[]).not.toContain("App Approvals");
    expect(TABS as readonly string[]).not.toContain("App Filings");
  });
  it("appends one approval row to App Approvals only", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const row = ["PAYROLL_RUN", "2026Q4", "fp", "{}", "APPROVE", "Julie", "2026-12-20T09:00:00.000Z"];
    await createReader(() => "tok", f, "SHEET").appendApproval(row);
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe(approvalsUrl("SHEET"));
    expect(decodeURIComponent(url)).toContain("App Approvals!A:G:append");
    expect(url).toContain("valueInputOption=RAW");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ values: [row] });
  });
  it("appends one filing row to App Filings only", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const row = ["F1", "2026Q4", "ABC123", "193.00", "2027-01-28", "TaxBandits", "Julie", "2027-01-28T17:00:00.000Z", ""];
    await createReader(() => "tok", f, "SHEET").appendFiling(row);
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe(filingsUrl("SHEET"));
    expect(decodeURIComponent(url)).toContain("App Filings!A:I:append");
    expect(JSON.parse(init.body)).toEqual({ values: [row] });
  });
  it("surfaces a failed or expired save", async () => {
    const bad = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }));
    await expect(createReader(() => "t", bad, "S").appendApproval(["x"])).rejects.toThrow("Could not save (403)");
    await expect(createReader(() => "t", bad, "S").appendFiling(["x"])).rejects.toThrow("Could not save (403)");
    const exp = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }));
    await expect(createReader(() => "t", exp, "S").appendFiling(["x"])).rejects.toBeInstanceOf(AuthExpiredError);
  });
});

describe("invoice approvals", () => {
  it("never reads the outbox in the batch, only on request", async () => {
    expect(TABS as readonly string[]).not.toContain("App Outbox");
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ values: [["Number"]] }) }));
    expect(await createReader(() => "tok", f, "SHEET").readOutbox()).toEqual([["Number"]]);
    expect(decodeURIComponent((f.mock.calls[0] as unknown as [string])[0])).toContain("/values/App Outbox?");
  });
  it("appends one row to App Send only", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    await createReader(() => "tok", f, "SHEET").appendSend(["9101", "fp", "SEND", "Julie", "2030-03-15T10:00:00.000Z"]);
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe(sendUrl("SHEET"));
    expect(decodeURIComponent(url)).toContain("App Send!A:E:append");
    expect(JSON.parse(init.body)).toEqual({ values: [["9101", "fp", "SEND", "Julie", "2030-03-15T10:00:00.000Z"]] });
  });
  it("surfaces a failed or expired save", async () => {
    const bad = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }));
    await expect(createReader(() => "t", bad, "S").appendSend(["x"])).rejects.toThrow("Could not save (403)");
    const exp = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }));
    await expect(createReader(() => "t", exp, "S").appendSend(["x"])).rejects.toBeInstanceOf(AuthExpiredError);
  });
});
