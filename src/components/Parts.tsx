// The frame of a work screen: a sticky index, then Needs you, Waiting and Closed on their own grounds, and the other
// person's work behind a line, outside your lists and counts.
import { useEffect, useState, type ReactNode } from "react";
import { homeLane, leadOf, otherLane, view, type Entry, type View, type Work, type WorkScreen } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";
import { NeedsList } from "./Needs.tsx";
import { ClosedList, WaitingList } from "./Rest.tsx";
import { Fenced } from "./ui.tsx";

const Late = ({ n }: { n: number }) => (n > 0 ? <em className="late">{n} late</em> : null);

/** Jumps to a part, never filters. Marks the part in view. */
export function Index({ v }: { v: View }) {
  const parts = ([["needs", "Needs you", v.needs.length, 0], ["waiting", "Waiting", v.waiting.length, v.late], ["closed", "Closed", v.closed.length, 0]] as const).filter(([k, , n]) => k === "needs" || n > 0);
  const [at, setAt] = useState<string>("needs");
  const keys = parts.map(([k]) => k).join(" ");
  useEffect(() => {
    const read = () => {
      const seen = keys.split(" ").filter((k) => { const el = document.getElementById(k); return !!el && el.getBoundingClientRect().top <= 140; });
      const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 0;
      setAt(seen[seen.length - 1] ?? "needs");
      if (end && seen.length && document.getElementById("numbers") === null) setAt(keys.split(" ").pop()!);
    };
    read();
    addEventListener("scroll", read, { passive: true });
    return () => removeEventListener("scroll", read);
  }, [keys]);
  return (
    <div className="index" role="navigation" aria-label="Jump to">
      {parts.map(([k, text, n, late]) => (
        <button key={k} type="button" aria-current={at === k ? "true" : undefined} onClick={() => document.getElementById(k)?.scrollIntoView()}><span>{text}</span> <b>{n}</b><Late n={late} /></button>
      ))}
    </div>
  );
}

/** `said`: the index right above it already says the heading on a phone. */
export const NeedsZone = ({ n, said, children }: { n: number; said: boolean; children: ReactNode }) =>
  <section className="zone needs" id="needs"><h2 className={"t-section" + (said ? " said" : "")}>Needs you <span>{n}</span></h2>{children}</section>;
export const WaitingZone = ({ n, late, children }: { n: number; late: number; children: ReactNode }) =>
  <section className="zone waiting" id="waiting"><h2 className="t-section">Waiting <span><Late n={late} />{n}</span></h2>{children}</section>;
export const ClosedZone = ({ n, children }: { n: number; children: ReactNode }) =>
  <section className="zone closed" id="closed"><h2 className="t-section">Closed <span>{n}</span></h2>{children}</section>;

export const Split = ({ left, right, only }: { left: ReactNode; right: ReactNode; only?: boolean }) =>
  <div className="split"><div className="left">{left}</div><div className={"right" + (only ? " only" : "")}>{right}</div></div>;

export const FenceBox = ({ who, children }: { who: Who; children: ReactNode }) => (
  <aside className="fence" aria-label={`For ${who}`}>
    <h2 className="t-name">For {who}</h2><p className="t-small quiet">Not in your count.</p>
    <Fenced.Provider value={true}>{children}</Fenced.Provider>
  </aside>
);

const Fold = ({ at, title, n, children }: { at: string; title: string; n: number; children: ReactNode }) =>
  n === 0 ? null : <details data-at={at}><summary className="fold"><span>{title}</span><span className="quiet">{n}</span></summary><div className="inner">{children}</div></details>;

/** The other person's whole flow on this screen: full cards, then Waiting and Closed folded. Nothing when they have none. */
export function Theirs({ v, screen, cleared, top, children, noClosed, current }: { v: View; screen: WorkScreen; cleared?: string; top?: ReactNode; children?: ReactNode; noClosed?: boolean; current?: string }) {
  if (v.empty && !top && !children) return null;
  return (
    <FenceBox who={v.who}>
      {(!v.empty || top) && (
        <details className="theirs" open={v.failures.length > 0 || undefined}>
          <summary className="fold"><span>{v.who}'s list</span><span className="quiet">{v.needs.length}</span></summary>
          {top}<NeedsList v={v} screen={screen} current={current} />
          {v.needs.length === 0 && !v.failures.length && !top && <p className="none">Nothing needs {v.who}.</p>}
          <div className="folds">
            <Fold at="waiting" title={"Waiting" + (v.late ? `, ${v.late} late` : "")} n={v.waiting.length}><WaitingList list={v.waiting} screen={screen} failures={v.failures} cleared={cleared} /></Fold>
            {!noClosed && <Fold at="closed" title="Closed" n={v.closed.length}><ClosedList list={v.closed} screen={screen} /></Fold>}
          </div>
        </details>
      )}
      {children}
    </FenceBox>
  );
}

export const NothingNeeds = ({ who, next }: { who: Who; next?: ReactNode }) =>
  <div className="lead"><h3 className="t-lead">Nothing needs you, {who}.</h3>{next && <p className="say">{next}</p>}</div>;

export interface WorkPageProps {
  who: Who; work: Work; screen: WorkScreen; head: ReactNode;
  top?: (v: View) => ReactNode; // stands in Needs before the list (the payroll run's own status)
  list?: (v: View) => View; // what the generic list still has to show when `top` already shows some of it
  after?: ReactNode; // in Needs after the list (payroll checks)
  next?: ReactNode; cleared?: string;
  closed?: ReactNode | null; // null: Closed is elsewhere on the page (Books)
}

/** Due, Payroll run, Filing kits and Books: your three parts, or "Nothing here is yours" and the other person's flow. */
export function WorkPage({ who, work, screen, head, top, list = (v) => v, after, next, cleared, closed }: WorkPageProps) {
  const mine = view(work, who, screen), theirs = view(work, otherLane(who), screen);
  if (mine.empty && homeLane(screen, who) !== who) {
    return (
      <div className="solo">{head}
        <section className="zone needs">
          <p className="t-name">Nothing here is yours, {who}.</p>
          <Theirs v={list(theirs)} screen={screen} cleared={cleared} noClosed={closed === null}
            top={top || after ? <Fenced.Provider value={true}>{top?.(theirs)}{after}</Fenced.Provider> : undefined} />
        </section>
      </div>
    );
  }
  const shown = list(mine), lead: Entry | undefined = top ? undefined : leadOf(shown);
  const nothing = !mine.needs.length && !mine.failures.length && !top;
  return (
    <Split only={closed === null}
      left={<>{head}<Index v={mine} />
        <NeedsZone n={mine.needs.length} said>
          {top?.(mine)}{nothing ? <NothingNeeds who={who} next={next} /> : <NeedsList v={shown} lead={lead} screen={screen} />}{after}
          <Theirs v={theirs} screen={screen} />
        </NeedsZone></>}
      right={<>
        <WaitingZone n={mine.waiting.length} late={mine.late}><WaitingList list={mine.waiting} screen={screen} failures={mine.failures} cleared={cleared} /></WaitingZone>
        {closed !== null && mine.closed.length > 0 && <ClosedZone n={mine.closed.length}><ClosedList list={mine.closed} screen={screen} /></ClosedZone>}
      </>} />
  );
}
