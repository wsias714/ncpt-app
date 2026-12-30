// Getting around: a header and a five-word bar on a phone, a rail that lists every screen on a desktop, and the Menu page.
// The numbers are the signed-in person's own Needs you, from `badge`; the other person's work never adds to them.
import type { ReactNode } from "react";
import { badge, type Badge, type Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

export type Screen = "today" | "tx" | "clients" | "reports" | "ar" | "deadlines" | "payroll" | "kits" | "mileage" | "menu";

const GROUPS: readonly (readonly [Screen, string][])[] = [
  [["today", "Today"], ["ar", "Invoices"], ["mileage", "Mileage"]],
  [["deadlines", "Due"], ["payroll", "Payroll run"], ["kits", "Filing kits"]],
  [["tx", "Books"], ["reports", "Reports"], ["clients", "Clients"]],
];
const TABS: readonly [Screen, string][] = [["today", "Today"], ["ar", "Invoices"], ["deadlines", "Due"], ["tx", "Books"], ["menu", "Menu"]];
// Screens with no tab of their own light the one they belong to.
const LIT: Partial<Record<Screen, Screen>> = { payroll: "deadlines", kits: "deadlines", mileage: "ar", reports: "menu", clients: "menu" };

export interface ShellProps {
  screen: Screen; who: Who; work: Work; busy: boolean;
  namesOn: boolean; forcedOff: boolean; // ?names=off: no switch, just the words
  go: (s: Screen) => void; onRefresh: () => void; onNames: () => void; onFeedback: () => void; onSignOut: () => void;
}

const spoken = (b: Badge): string => (b.count ? `, ${b.count} for you${b.late ? ", late" : ""}` : "");

function NavButton({ s, text, on, p }: { s: Screen; text: string; on: boolean; p: ShellProps }) {
  const b = badge(p.work, p.who, s);
  return (
    <button type="button" aria-current={on ? "page" : undefined} aria-label={text + spoken(b)} onClick={() => p.go(s)}>
      <span>{text}</span>{b.count > 0 && <sup className={b.late ? "late" : ""}>{b.count}</sup>}
    </button>
  );
}

const Names = ({ p }: { p: ShellProps }) => (p.forcedOff
  ? <span className="namesoff quiet">Names off</span>
  : <button type="button" className="switch" role="switch" aria-checked={p.namesOn} onClick={p.onNames}><span>Names</span><i aria-hidden="true" /></button>);
const Refresh = ({ p }: { p: ShellProps }) => <button type="button" className="line" onClick={p.onRefresh} disabled={p.busy}>{p.busy ? "Loading..." : "Refresh"}</button>;

export function Shell({ children, ...p }: ShellProps & { children: ReactNode }) {
  const lit = LIT[p.screen] ?? p.screen;
  return (
    <>
      <div className="app">
        <nav className="rail" aria-label="Main">
          <div>
            <div className="mark">NCPT Books</div>
            {GROUPS.map((g, n) => <ul key={n}>{g.map(([s, text]) => <li key={s}><NavButton s={s} text={text} on={p.screen === s} p={p} /></li>)}</ul>)}
          </div>
          <div className="set">
            <Names p={p} /><Refresh p={p} />
            <button type="button" className="line" onClick={p.onFeedback}>Feedback</button>
            <button type="button" className="line" onClick={p.onSignOut}>Sign out</button>
            <small>Signed in as {p.who}</small>
          </div>
        </nav>
        <div>
          <header className="top"><div className="mark">NCPT Books</div><Refresh p={p} /><Names p={p} /></header>
          <main tabIndex={-1}>{children}</main>
        </div>
      </div>
      <nav className="tabs" aria-label="Main">
        {TABS.map(([s, text]) => <NavButton key={s} s={s} text={text} on={lit === s} p={p} />)}
      </nav>
    </>
  );
}

export function MenuScreen(p: ShellProps) {
  return (
    <div className="menu">
      <h1 className="unseen">Menu</h1>
      {GROUPS.map((g, n) => (
        <ul key={n}>{g.map(([s, text]) => {
          const b = badge(p.work, p.who, s);
          return <li key={s}><button type="button" onClick={() => p.go(s)}><span>{text}</span>{b.count > 0 && <span className={b.late ? "late" : ""}>{b.count} for you</span>}</button></li>;
        })}</ul>
      ))}
      <div className="set">
        <div className="flip"><span>{p.namesOn ? "Showing client names" : "Showing codes only"}</span><Names p={p} /></div>
        <Refresh p={p} />
        <button type="button" className="line" onClick={p.onFeedback}>Feedback</button>
        <button type="button" className="line" onClick={p.onSignOut}>Sign out</button>
        <p className="quiet">Signed in as {p.who}</p>
      </div>
    </div>
  );
}
