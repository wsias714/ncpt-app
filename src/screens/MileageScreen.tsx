import { useState } from "react";
import { useLabel } from "../components/NamesContext.tsx";
import {
  START_CODE, WEEKDAYS, dayStarts, homeMiles, legs, mileageCodes, mileageSetKey,
  type MileageData, type MileageSetting,
} from "../lib/mileage.ts";

interface Props {
  data: MileageData | null; // null: not published yet
  start: string;            // first date the app counts (the app is the source from then)
  knownCodes?: string[];    // codes with a visit on the To do list, so a patient can get miles before their first counted visit
  onSet: (code: string, after: string, miles: number, weekday: string) => Promise<void>;
  onDayStart: (weekday: string, place: string) => Promise<void>;
}

// One number field with its own Save. A save is one appended row; the screen shows the saved value at once and
// Python republishes the real view within the hour.
function MilesField({ value, label, onSave }: { value: number | null; label: string; onSave: (miles: number) => Promise<void> }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const [state, setState] = useState<"" | "saving" | "saved" | string>("");
  const n = Number(text);
  const ok = text.trim() !== "" && Number.isFinite(n) && n >= 0;
  const save = async () => {
    setState("saving");
    try { await onSave(n); setState("saved"); }
    catch (e) { setState(e instanceof Error ? e.message : "Could not save"); }
  };
  return (
    <span className="mfield">
      <input type="number" inputMode="decimal" min="0" step="0.1" value={text} aria-label={label}
        onChange={(e) => { setText(e.target.value); setState(""); }} />
      <button className="btn sm" disabled={!ok || state === "saving" || (value !== null && n === value && state !== "")} onClick={save}>
        {state === "saving" ? "Saving..." : "Save"}
      </button>
      {state === "saved" && <span className="ok small">Saved</span>}
      {state !== "" && state !== "saving" && state !== "saved" && <span className="warn small">{state}</span>}
    </span>
  );
}

function AddLeg({ code, others, onSet }: { code: string; others: string[]; onSet: Props["onSet"] }) {
  const label = useLabel();
  const [after, setAfter] = useState("");
  const [miles, setMiles] = useState("");
  const [msg, setMsg] = useState("");
  const n = Number(miles);
  const ok = !!after && miles.trim() !== "" && Number.isFinite(n) && n >= 0;
  return (
    <div className="mfield addleg">
      <select value={after} onChange={(e) => setAfter(e.target.value)} aria-label="After which patient or place">
        <option value="">After...</option>
        {others.map((o) => <option key={o} value={o}>{o.startsWith("Customer ") ? label(o) : o}</option>)}
      </select>
      <input type="number" inputMode="decimal" min="0" step="0.1" placeholder="miles" value={miles} aria-label="Miles"
        onChange={(e) => { setMiles(e.target.value); setMsg(""); }} />
      <button className="btn sm" disabled={!ok} onClick={async () => {
        try { await onSet(code, after, n, ""); setMsg("Saved"); setAfter(""); setMiles(""); }
        catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
      }}>Add</button>
      {msg && <span className={msg === "Saved" ? "ok small" : "warn small"}>{msg}</span>}
    </div>
  );
}

export function MileageScreen({ data, start, knownCodes = [], onSet, onDayStart }: Props) {
  const label = useLabel();
  const [place, setPlace] = useState("");
  const [weekday, setWeekday] = useState<string>("Tue");
  const [msg, setMsg] = useState("");
  if (!data) return <section><h2>Mileage</h2><p className="muted">Mileage has not been published yet. The app counts miles from {start}; until then Stride stays the source.</p></section>;
  const codes = [...new Set([...mileageCodes(data), ...knownCodes])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const starts = dayStarts(data);
  const places = [...new Set([...starts.map((s) => s.after), ...data.settings.filter((s) => s.after && !s.after.startsWith("Customer ")).map((s) => s.after)])];
  const sorted = (xs: MileageSetting[]) => [...xs].sort((a, b) => a.after.localeCompare(b.after));
  return (
    <section>
      <h2>Mileage</h2>
      <p className="sub">
        Miles are counted from {start}. Enter a patient's one-way miles from home once; every visit uses it. When a visit follows another
        patient the same day, the miles come from the prior patient (until you enter that leg, the patient's standard miles are used).
        Creating a visit's invoice confirms its miles, so there is nothing else to tap. Stride stays the source before {start}.
      </p>

      <h3>Day starts</h3>
      <ul className="list">
        {starts.length === 0 && <li className="muted">Every day starts at home.</li>}
        {starts.map((s) => <li key={s.weekday}><span className="grow">{s.weekday}: starts at {s.after}</span></li>)}
      </ul>
      <div className="mfield addleg">
        <select value={weekday} onChange={(e) => setWeekday(e.target.value)} aria-label="Weekday">
          {WEEKDAYS.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
        <input type="text" placeholder="starts at (a place)" value={place} aria-label="Place" onChange={(e) => { setPlace(e.target.value); setMsg(""); }} />
        <button className="btn sm" disabled={!place.trim()} onClick={async () => {
          try { await onDayStart(weekday, place); setMsg("Saved"); setPlace(""); }
          catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
        }}>Set</button>
        {msg && <span className={msg === "Saved" ? "ok small" : "warn small"}>{msg}</span>}
      </div>
      <p className="sub">A place has no patient code; give each patient the miles from that place below (After...). Without it, the standard miles are used and marked estimated.</p>

      {codes.length === 0 && <p className="muted">No patients yet. They appear here with their first upcoming visit.</p>}
      {codes.map((c) => {
        const missing = homeMiles(data, c) === null;
        return (
          <div className="card" key={c}>
            <h3>{label(c)}</h3>
            <div className="row">
              <span className="grow">Miles from home, one way{missing && <span className="warn small"> (not entered yet)</span>}</span>
              <MilesField key={`h-${c}-${homeMiles(data, c)}`} value={homeMiles(data, c)} label={`${c} miles from home`}
                onSave={(m) => onSet(c, "", m, "")} />
            </div>
            {sorted(legs(data, c)).map((l) => (
              <div className="row" key={mileageSetKey(l)}>
                <span className="grow">After {l.after.startsWith("Customer ") ? label(l.after) : l.after}</span>
                <MilesField key={`l-${mileageSetKey(l)}-${l.miles}`} value={l.miles} label={`${c} miles after ${l.after}`}
                  onSave={(m) => onSet(c, l.after, m, "")} />
              </div>
            ))}
            <AddLeg code={c} others={[...codes.filter((o) => o !== c), ...places.filter((p) => p !== START_CODE)]} onSet={onSet} />
          </div>
        );
      })}
    </section>
  );
}
