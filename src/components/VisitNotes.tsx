import { dayShort, noteCheck, noteLink, noteQuiet, type VisitNote } from "../lib/upcoming.ts";
import { useLabel } from "./NamesContext.tsx";

function Line({ v, code, monthly }: { v: VisitNote; code: string; monthly: boolean }) {
  const label = useLabel();
  const c = noteCheck(v);
  const who = v.code !== code ? label(v.code) : "";
  const lead = [monthly ? dayShort(v.date) : "", who].filter(Boolean).join(" ");
  return (
    <li className={"visit " + c.tone}>
      <span className="mark" aria-hidden="true">{c.tone === "ok" ? "\u2713" : c.tone === "warn" ? "!" : "\u00b7"}</span>
      <span className="grow">{lead ? lead + ": " : ""}{c.text}</span>
      {noteLink(v) && <a href={noteLink(v)} target="_blank" rel="noopener noreferrer">Open note</a>}
    </li>
  );
}

// Note check per visit. A month folds its visits behind one count; future visits stay quiet unless the address is missing.
export function VisitNotes({ notes, code, monthly, quiet = false }: { notes: VisitNote[]; code: string; monthly: boolean; quiet?: boolean }) {
  // a coming visit with its address says nothing on a card; `quiet` lists it anyway (Today names every visit)
  const shown = notes.filter((v) => quiet || !noteQuiet(v));
  if (!shown.length) return null;
  const lines = <ul className="visits">{shown.map((v, i) => <Line key={v.date + v.code + i} v={v} code={code} monthly={monthly} />)}</ul>;
  if (!monthly) return lines;
  const done = notes.filter((v) => v.over);
  const filed = done.filter((v) => v.filed).length;
  const problems = shown.filter((v) => noteCheck(v).tone === "warn").length;
  return (
    <details className="visitfold">
      <summary className={problems ? "amber" : "ok"}>
        {filed} of {done.length} notes filed{problems ? `, ${problems} to check` : ""}
      </summary>
      {lines}
    </details>
  );
}
