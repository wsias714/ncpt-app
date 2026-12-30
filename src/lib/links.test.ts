import { describe, expect, it } from "vitest";
import { linkPayload, LINKS_HEAD, parseLinks } from "./links.ts";
import { sendRow } from "./outbox.ts";

describe("App Links", () => {
  it("reads clients and answers in force, codes only", () => {
    const d = parseLinks([[...LINKS_HEAD],
      ["CLIENT", "", "Customer A", "", "", "", "200", ""],
      ["CLIENT", "", "Customer Q", "PROSPECT", "", "", "", ""],
      ["CLIENT", "", "Doe, Pat", "", "", "", "", ""], // not shaped like a code: never shown
      ["LINK", "U-1", "Customer Q", "LINK", "2030-03-12T09:00-08:00", "2030-03-12T10:00-08:00", "", "w"],
      ["LINK", "U-2", "", "SKIP", "2030-03-13T09:00-08:00", "2030-03-13T10:00-08:00", "", "w"]]);
    expect(d.clients).toEqual([{ code: "Customer A", price: 200, prospect: false }, { code: "Customer Q", price: null, prospect: true }]);
    expect(d.links.map((l) => [l.key, l.kind, l.code])).toEqual([["U-1", "LINK", "Customer Q"], ["U-2", "SKIP", ""]]);
    expect(parseLinks([])).toEqual({ clients: [], links: [], noAddress: [] });
    expect(parseLinks([[...LINKS_HEAD], ["ADDRESS", "U-3", "Customer A", "ONFILE", "2030-04-01T09:00-07:00", "2030-04-01T10:00-07:00", "", ""]]).noAddress)
      .toEqual([{ code: "Customer A", start: "2030-04-01T09:00-07:00", onFile: true }]);
  });
  it("sends the client and, only when needed, the price; the row keeps them", () => {
    expect(linkPayload("fp", "Customer Q", 225)).toBe("fp|Customer Q|225");
    expect(linkPayload("fp", "Customer A", null)).toBe("fp|Customer A");
    const now = new Date("2030-03-12T00:00:00Z");
    expect(sendRow("LINK", "U-1", "fp|Customer Q|225", "Julie", now).slice(0, 3)).toEqual(["U-1", "fp|Customer Q|225", "LINK"]);
    expect(sendRow("SKIP", "U-1", "fp", "Julie", now).slice(0, 3)).toEqual(["U-1", "fp", "SKIP"]);
    expect(sendRow("PROSPECT", "U-1", "fp|Customer Q", "Julie", now).slice(0, 3)).toEqual(["U-1", "fp|Customer Q", "PROSPECT"]);
    expect(sendRow("DROP", "Customer Q", "", "Julie", now).slice(0, 3)).toEqual(["Customer Q", "", "DROP"]);
    expect(sendRow("UNLINK", "U-1", "fp", "Julie", now).slice(0, 3)).toEqual(["U-1", "", "UNLINK"]);
  });
});
