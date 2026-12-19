// One App Feedback row: [Id, Kind, Text, When, Who, Device, Version, Status]. Status is left blank for Python.
import type { FeedbackItem } from "./feedback.js";
import type { Who } from "./who.ts";

export function feedbackRow(item: FeedbackItem, who: Who): string[] {
  return [item.id, item.kind, item.text, item.ts, who, `${item.device.kind} ${item.device.screen}`, item.version];
}
