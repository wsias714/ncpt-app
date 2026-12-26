import { useState } from "react";
import { useLabel } from "../components/NamesContext.tsx";
import { mileageDays, waitingReason, type MileageData, type MileageVisit } from "../lib/mileage.ts";

interface Props {
  data: MileageData | null; // null: not published yet
  start: string;            // first date the app counts (the app is the source from then)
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
  return (
    <div className="row">
      <span className="grow">
        {v.time} {label(v.code)}
        {v.missing && <span className="warn small"> ({waitingReason(v.missing)})</span>}
        {state === "saved" && <span className="ok small"> Saved, miles update within the hour</span>}
        {state !== "" && state !== "saving" && state !== "saved" && <span className="warn small"> {state}</span>}
      </span>
      {(v.canGoHome || v.homeFirst) && (
        <button className="btn sm" aria-pressed={on} disabled={state === "saving"} onClick={toggle}>
          {on ? "✓ Went home first" : "Went home first"}
        </button>
      )}
      <span>{v.miles === null ? "" : `${v.miles} mi`}</span>
    </div>
  );
}

export function MileageScreen({ data, start, onHomeFirst }: Props) {
  const days = data ? mileageDays(data) : [];
  return (
    <section>
      <h2>Mileage</h2>
      <p className="sub">
        Counted from {start}, from each filed visit note and the address on the calendar event: home, each patient in turn,
        then home. A couple seen together is one stop. If you went home between two visits, tap "Went home first".
      </p>
      {days.length === 0 && <p className="muted">No visits counted yet. A day appears after its visit note is filed.</p>}
      {days.map((d) => (
        <div className="card" key={d.date}>
          <h3>{d.date} {d.waiting ? <span className="warn small">not counted yet</span> : <span className="small">{d.total} mi</span>}</h3>
          {d.visits.map((v) => <Visit key={`${v.key}-${v.homeFirst}`} v={v} onHomeFirst={onHomeFirst} />)}
        </div>
      ))}
    </section>
  );
}
