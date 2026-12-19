import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import appSource from "../App.tsx?raw";
import { FeedbackLink } from "../components/FeedbackLink.tsx";
import { feedbackRow } from "./feedbackRow.ts";
import { createReader, feedbackUrl } from "./sheets.ts";

const ITEM = { id: "0123456789abcdef", app: "ncpt", kind: "bug" as const, text: "The total looks wrong", ts: "2026-12-18T20:00:00.000Z",
  version: "", device: { kind: "mobile", ua: "test agent", screen: "390x800", standalone: "true" } };

describe("feedback button", () => {
  it("is in the header", () => {
    expect(renderToStaticMarkup(createElement(FeedbackLink, { onOpen: () => {} }))).toContain(">Feedback</button>");
    expect(appSource.slice(appSource.indexOf("<header>"), appSource.indexOf("</header>"))).toContain("<FeedbackLink");
  });

  it("sends the typed note only: no user agent, no screen data", () => {
    expect(feedbackRow(ITEM, "Julie")).toEqual(["0123456789abcdef", "bug", "The total looks wrong", "2026-12-18T20:00:00.000Z",
      "Julie", "mobile 390x800", ""]);
  });

  it("appends one row to App Feedback as raw text", async () => {
    const calls: { url: string; body?: string }[] = [];
    const reader = createReader(() => "token", async (url, init) => { calls.push({ url, body: init.body }); return { ok: true, status: 200, json: async () => ({}) }; }, "SHEET");
    await reader.appendFeedback(feedbackRow(ITEM, "Wade"));
    expect(calls.map((c) => c.url)).toEqual([feedbackUrl("SHEET")]);
    expect(calls[0].url).toContain("App%20Feedback");
    expect(calls[0].url).toContain("valueInputOption=RAW");
    expect(JSON.parse(calls[0].body!).values).toHaveLength(1);
  });
});
