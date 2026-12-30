import { describe, expect, it } from "vitest";
import { BLANK_CLIENT, newClientProblem, newClientRow } from "./newClient.ts";

const full = { ...BLANK_CLIENT, first: " Ora ", last: "Vance", price: "225", address: "made-up address" };

describe("new client form", () => {
  it("asks for what billing needs; a prospect needs only a name", () => {
    expect(newClientProblem(BLANK_CLIENT)).toMatch(/name/);
    expect(newClientProblem({ ...full, price: "" })).toMatch(/price/);
    expect(newClientProblem({ ...full, invoiceBy: "Email" })).toMatch(/email/);
    expect(newClientProblem({ ...full, address: " " })).toMatch(/address/);
    expect(newClientProblem(full)).toBe("");
    expect(newClientProblem({ ...BLANK_CLIENT, first: "Ora", last: "Vance", stage: "Prospect" })).toBe("");
  });
  it("writes the columns in the tab's order, trimmed", () => {
    expect(newClientRow(full, "Julie", new Date("2030-03-12T00:00:00Z"))).toEqual(
      ["Ora", "Vance", "Client", "Per visit", "225", "Hour", "Hand", "", "", "made-up address", "Julie", "2030-03-12T00:00:00.000Z"]);
  });
});
