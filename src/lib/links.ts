// Linking an unlinked calendar event to a client (the script's Links.gs). `App Links` is codes only: a CLIENT row per
// client code (price per hour when one is set) and a LINK row per answer still in force, for Undo. Calendar titles and
// names never reach the app; names are looked up on screen from the codes when names are on.
import { text, toNumber, type Grid } from "./parse.ts";

export const LINKS_TAB = "App Links";
export const LINKS_HEAD = ["Type", "Key", "Code", "Kind", "Start", "End", "Price", "When"] as const;

// prospect: had a call, not a client yet (their price, if any, is only a quote).
export interface LinkClient { code: string; price: number | null; prospect: boolean }
export interface AppLink { key: string; code: string; kind: "LINK" | "SKIP" | "PROSPECT"; start: string; end: string }
// A coming appointment with no address on the calendar; onFile: the client sheet has one to copy.
export interface NoAddress { code: string; start: string; onFile: boolean }
export interface LinksData { clients: LinkClient[]; links: AppLink[]; noAddress: NoAddress[] }
export const NO_LINKS: LinksData = { clients: [], links: [], noAddress: [] };

const CODE_RE = /^Customer [A-Z0-9]{1,3}$/;

export function parseLinks(grid: Grid): LinksData {
  if (!grid || grid.length < 2) return NO_LINKS;
  const head = (grid[0] ?? []).map(text);
  const at = (r: unknown[], h: string) => { const i = head.indexOf(h); return i < 0 ? "" : text(r[i]); };
  const out: LinksData = { clients: [], links: [], noAddress: [] };
  for (const r of grid.slice(1)) {
    if (!Array.isArray(r)) continue;
    const type = at(r, "Type"), code = at(r, "Code");
    if (type === "CLIENT" && CODE_RE.test(code)) out.clients.push({ code, price: toNumber(at(r, "Price")), prospect: at(r, "Kind") === "PROSPECT" });
    else if (type === "ADDRESS" && at(r, "Start")) out.noAddress.push({ code: CODE_RE.test(code) ? code : "", start: at(r, "Start"), onFile: at(r, "Kind") === "ONFILE" });
    else if (type === "LINK" && at(r, "Key")) {
      const k = at(r, "Kind"), kind = k === "SKIP" || k === "PROSPECT" ? k : "LINK";
      if (kind === "SKIP" || CODE_RE.test(code)) out.links.push({ key: at(r, "Key"), code: kind === "SKIP" ? "" : code, kind, start: at(r, "Start"), end: at(r, "End") });
    }
  }
  return out;
}

/** What one answer sends: the event's fingerprint, then the client and, for a client with no price yet, the price. */
export const linkPayload = (fingerprint: string, code: string, price: number | null): string =>
  [fingerprint, code, ...(price === null ? [] : [String(price)])].join("|");
