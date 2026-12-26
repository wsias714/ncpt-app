import { describe, expect, it } from "vitest";
import { homeFirstRow, mileageDays, mileageNote, parseMileage, waitingReason } from "./mileage.ts";

const H = ["Kind", "Key", "Code", "Date", "Time", "Miles", "Estimated", "Missing", "Confirmed", "After", "Weekday", "Home first", "Can go home"];
const row = (key: string, code: string, date: string, time: string, miles: string, missing = "", home = "", can = "") =>
  ["visit", key, code, date, time, miles, "", missing, "yes", "", "", home, can];

describe("mileage", () => {
  const d = parseMileage([H, row("V-2", "Customer K", "2030-01-04", "11:00", "16.4", "", "yes", "yes"),
    row("V-1", "Customer V", "2030-01-04", "09:00", "8.2"),
    row("V-3", "Customer V", "2030-01-05", "09:00", "", "Customer V NO_LOCATION")]);

  it("groups by day, newest first, with a total", () => {
    const days = mileageDays(d);
    expect(days.map((x) => [x.date, x.total, x.waiting])).toEqual([["2030-01-05", 0, true], ["2030-01-04", 24.6, false]]);
    expect(days[1]!.visits.map((v) => [v.key, v.homeFirst, v.canGoHome])).toEqual([["V-1", false, false], ["V-2", true, true]]);
  });

  it("words the note and the reason", () => {
    expect(mileageNote(d.visits.get("V-1"))).toBe("Mileage 8.2 mi counted");
    expect(mileageNote(d.visits.get("V-3"))).toBe("");
    expect(waitingReason("Customer V NO_LOCATION")).toContain("address");
  });

  it("writes one override row and ignores junk", () => {
    const now = new Date("2030-01-05T10:00:00Z");
    expect(homeFirstRow("V-2", true, "Julie", now)).toEqual(["HOMEFIRST", "V-2", "1", "", "Julie", "2030-01-05T10:00:00.000Z"]);
    expect(parseMileage(null).visits.size).toBe(0);
  });
});
