import { describe, expect, it } from "vitest";
import { dayStartRow, dayStarts, homeMiles, legs, mileageCodes, mileageNote, mileageSetRow, parseMileage } from "./mileage.ts";

const H = ["Kind", "Key", "Code", "Date", "Time", "Miles", "Estimated", "Missing", "Confirmed", "After", "Weekday"];
const grid = [
  H,
  ["visit", "V-1", "Customer V", "2030-01-05", "09:00", 18, "", "", "", "", ""],
  ["visit", "V-2", "Customer K", "2030-01-05", "11:00", 19, "yes", "", "yes", "", ""],
  ["visit", "V-3", "Customer Z", "2030-01-06", "09:00", "", "", "Customer Z: miles from home", "", "", ""],
  ["visit", "V-4", "not a code", "2030-01-06", "10:00", 5, "", "", "", "", ""],
  ["setting", "", "Customer V", "", "", 18, "", "", "", "", ""],
  ["setting", "", "Customer K", "", "", 5, "", "", "", "Customer V", ""],
  ["setting", "", "START", "", "", "", "", "", "", "Grandparents", "Tue"],
];

describe("mileage", () => {
  const d = parseMileage(grid);
  it("reads visits and settings, dropping rows that are not codes", () => {
    expect([...d.visits.keys()]).toEqual(["V-1", "V-2", "V-3"]);
    expect(d.settings).toHaveLength(3);
  });
  it("the note says what counts and that creating the invoice confirms it", () => {
    expect(mileageNote(d.visits.get("V-1"))).toBe("Mileage 18 mi, counted when you create the invoice");
    expect(mileageNote(d.visits.get("V-2"))).toBe("Mileage 19 mi counted");
    expect(mileageNote(d.visits.get("V-3"))).toBe("Mileage: enter miles from home for Customer Z on the Mileage screen");
    expect(mileageNote(undefined)).toBe("");
  });
  it("an estimated visit says so", () => {
    const e = parseMileage([H, ["visit", "V-9", "Customer K", "2030-01-05", "11:00", 14, "yes", "", "", "", ""]]);
    expect(mileageNote(e.visits.get("V-9"))).toContain("estimated");
  });
  it("lists every code with a setting or a visit, once", () => {
    expect(mileageCodes(d)).toEqual(["Customer K", "Customer V", "Customer Z"]);
  });
  it("finds home miles, legs and day starts", () => {
    expect(homeMiles(d, "Customer V")).toBe(18);
    expect(homeMiles(d, "Customer K")).toBeNull();
    expect(legs(d, "Customer K").map((l) => [l.after, l.miles])).toEqual([["Customer V", 5]]);
    expect(dayStarts(d).map((s) => [s.weekday, s.after])).toEqual([["Tue", "Grandparents"]]);
  });
  it("an edit row is [Code, After, Miles, Weekday, Who, When], rounded to a tenth, never negative", () => {
    const now = new Date("2030-01-05T10:00:00Z");
    expect(mileageSetRow("Customer V", "", 18.04, "", "Julie", now)).toEqual(["Customer V", "", "18", "", "Julie", "2030-01-05T10:00:00.000Z"]);
    expect(dayStartRow("Tue", "Grandparents", "Wade", now)).toEqual(["START", "Grandparents", "0", "Tue", "Wade", "2030-01-05T10:00:00.000Z"]);
    expect(() => mileageSetRow("Customer V", "", -1, "", "Julie")).toThrow();
    expect(() => mileageSetRow("Customer V", "", Number.NaN, "", "Julie")).toThrow();
  });
  it("an empty or missing tab shows nothing", () => {
    expect(parseMileage(null).visits.size).toBe(0);
    expect(parseMileage([]).settings).toEqual([]);
  });
});
