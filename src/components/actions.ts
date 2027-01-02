// What a tap can ask for, from any screen. Everything that writes opens a sheet (`ask`); the one exception is Cancel send,
// which acts at once. App owns the handlers.
import { createContext, useContext } from "react";
import type { Deadline } from "../lib/deadlines.ts";
import type { CheckOff } from "../lib/filings.ts";
import type { InvoiceDetail } from "../lib/invoiceDetail.ts";
import type { Kit } from "../lib/kits.ts";
import type { AppLink, LinkClient } from "../lib/links.ts";
import type { MileageVisit } from "../lib/mileage.ts";
import type { MarkAction, OutboxItem } from "../lib/outbox.ts";
import type { ArItem, Decision, Match, MatchChoice, Tx } from "../lib/parse.ts";
import type { ApprovalAction, PayrollRun } from "../lib/payroll.ts";
import type { UpcomingRow } from "../lib/upcoming.ts";
import type { Screen } from "./Shell.tsx";

export type Ask =
  | { k: "create"; row: UpcomingRow }
  | { k: "send"; item: OutboxItem }
  | { k: "closeout"; item: OutboxItem }
  | { k: "mark"; invoice: ArItem; action: MarkAction }
  | { k: "match"; match: Match; choice: MatchChoice }
  | { k: "check"; deadline: Deadline; mark: CheckOff }
  | { k: "run"; action: ApprovalAction; run: PayrollRun }
  | { k: "book"; tx: Tx }
  | { k: "link"; row: UpcomingRow }
  | { k: "unlink"; link: AppLink }
  | { k: "drop"; code: string }
  | { k: "newClient" };

export interface Actions {
  today: string; year: string;
  ask: (a: Ask) => void;
  go: (s: Screen, at?: string) => void; // at: the kind of work to land on
  readMail: (number: string) => void;
  reviewDraft: (number: string) => void;
  openKit: (k: Kit) => void;
  cancelSend: (i: OutboxItem) => Promise<void>;
  namesOn: boolean; forcedOff: boolean; turnNamesOn: () => void;
  canEmail: boolean;
  refreshCalendar: (number: string) => Promise<void>; // number "" = just re-read the visits
  mileage: ReadonlyMap<string, MileageVisit> | undefined;
  invoiceDetail: ReadonlyMap<string, InvoiceDetail>;
  clients: LinkClient[]; // who an unlinked calendar event can be linked to
  latest: Map<string, Decision>; accountNames: Map<string, string>;
}
export const ActionsContext = createContext<Actions | null>(null);
export function useActions(): Actions {
  const a = useContext(ActionsContext);
  if (!a) throw new Error("Actions are missing");
  return a;
}
