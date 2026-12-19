// The shared in-app Feedback button (~/Projects/_shared/feedback), opened from the header. A tap appends one row to the
// `App Feedback` tab of the NCPT Books Sheet; the hourly Python publish screens it for patient identifiers before it
// leaves Google. Only the typed note travels: no screenshot, no Sheet data, no screen contents.
import { initFeedback, type FeedbackItem } from "./lib/feedback.js";
import { feedbackRow } from "./lib/feedbackRow.ts";
import type { Who } from "./lib/who.ts";

export const WARNING = "No patient names or clinical details.";

// The widget can only be built once per page (a second initFeedback returns an inert handle), so keep the first one:
// signing out and in again, or StrictMode running the effect twice, must not leave a dead button.
let widget: ReturnType<typeof initFeedback> | null = null;

export function startFeedback(append: (row: string[]) => Promise<void>, who: () => Who | null) {
  if (widget) return widget;
  widget = initFeedback({
    app: "ncpt",
    fab: false, // opened from the header
    bottom: 76, // clears the tab bar
    upload: async (item: FeedbackItem) => {
      const by = who();
      if (!by) throw new Error("no user yet"); // stays queued on the device
      await append(feedbackRow(item, by));
    },
  });
  const box = document.querySelector("#app-feedback-root textarea");
  if (box && !document.getElementById("app-feedback-warning")) {
    const line = document.createElement("div");
    line.id = "app-feedback-warning";
    line.textContent = WARNING;
    Object.assign(line.style, { fontSize: "13px", color: "#e8b84a", marginBottom: "8px" });
    box.before(line);
  }
  return widget;
}
