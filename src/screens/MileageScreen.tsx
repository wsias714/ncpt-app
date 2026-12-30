import { useState } from "react";
import { useLabel } from "../components/NamesContext.tsx";
import { Head } from "../components/ui.tsx";
import { mileageDays, waitingReason, type MileageData, type MileageVisit } from "../lib/mileage.ts";
import { cap, clockWords, longDay, stop } from "../lib/say.ts";

interface Props {
  data: MileageData | null; // null: not published yet
  failed: boolean;          // could not load
  start: string;            // first date the app counts (the app is the source from then)
  year: string;
  onHomeFirst: (key: string, on: boolean) => Promise<void>;
}

function Visit({ v, onHomeFirst }: { v: MileageVisit; onHomeFirst: Props["onHomeFirst"] }) {
  const label = useLabel();
  const [on, setOn] = useState(v.homeFirst);
  const [state, setState] = useState<"" | "saving" | "saved" | string>("");
  const toggle = async () => {
    setState("saving");
    try { await onHomeFirst(v.key, !on); setOn(!on); setState("saved"); }
    catch (e) { setState(e instanceof Error ? e.message : "Could not save"); }
  };
  const bad = state !== "" && state !== "saving" && state !== "saved";
  return (
    <li><div className="wrow">
      <span>{v.code === "unlinked" ? "Client not set up yet" : label(v.code)}</span><span className="nowrap">{v.miles === null ? "" : `${v.miles} mi`}</span>
      <span className="t-small">{clockWords("T" + v.time) || v.time}</span><span />
      {v.missing && <span className="t-small wide late">{stop(cap(waitingReason(v.missing)))}</span>}
      {(v.canGoHome || v.homeFirst) && <button type="button" className="tickbox wide" aria-pressed={on} disabled={state === "saving"} onClick={toggle}><i aria-hidden="true" /><span>Went home first</span></button>}
      <span className={"t-small wide" + (bad ? " late" : "")} role="status">{state === "saving" ? "Saving..." : state === "saved" ? "Saved. The miles update within the hour." : bad ? stop(state) : ""}</span>
    </div></li>
  );
}

export function MileageScreen({ data, failed, start, year, onHomeFirst }: Props) {
  const days = data ? mileageDays(data) : [];
  return (
    <div className="solo">
      <Head title="Mileage">
        <p>Counted from {start}, from each filed visit note and the address on the calendar event: home, each patient in turn, then home. A couple seen together is one stop. If you went home between two visits, tap Went home first.</p>
      </Head>
      <div className="page">
        {failed && <p className="late" role="status">Mileage could not load. Tap Refresh.</p>}
        {!failed && days.length === 0 && <p className="quiet">No visits counted yet. A day appears after its visit note is filed.</p>}
        {days.map((d) => (
          <section className="group" key={d.date}>
            <h2 className="t-group"><span>{longDay(d.date, year)}</span><span className={d.waiting ? "late" : "quiet"}>{d.waiting ? "Not counted yet" : `${d.total} mi`}</span></h2>
            <ul className="wait">{d.visits.map((v) => <Visit key={`${v.key}-${v.homeFirst}`} v={v} onHomeFirst={onHomeFirst} />)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
