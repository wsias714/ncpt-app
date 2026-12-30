import { useState } from "react";
import { WorkPage } from "../components/Parts.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Act, Fenced, FigRow, Head, Out, Sum } from "../components/ui.tsx";
import { dayLabel, type Deadline } from "../lib/deadlines.ts";
import { filingRow, validateFiling, type FilingInput } from "../lib/filings.ts";
import { deadlinesForKit, failingTies, yearEndTies, type Kit, type KitStatus, type KitTie } from "../lib/kits.ts";
import { money } from "../lib/parse.ts";
import { dueWords, methodWords, plural, stop } from "../lib/say.ts";
import { deadlineKey, type Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

export interface KitProps {
  kits: Kit[]; deadlines: Deadline[]; today: string; work: Work; who: Who;
  selected: string | null; // key of the open kit
  onSelect: (key: string | null) => void;
  filed: ReadonlySet<string>; // "Id|Period" recorded this session (memory only)
  onFile: (rows: string[][], keys: string[]) => Promise<void>;
}

const STATUS: Record<KitStatus, string> = { ready: "Ready to file.", verify: "To verify before filing.", check: "A tie-out is failing.", blocked: "Blocked." };

const Ties = ({ ties }: { ties: KitTie[] }) => (
  <ul className="wait">
    {ties.map((t) => (
      <li key={t.name || t.label}><div className="wrow">
        <span className={t.status === "FAIL" ? "late" : ""}>{t.label}</span><span className={"nowrap" + (t.status === "FAIL" ? " late" : "")}>{t.status === "FAIL" ? "Does not tie" : t.status === "ok" ? "Ties" : "Not checked"}</span>
        <span className="t-small wide">{[t.value, t.note].filter(Boolean).join(", ")}</span>
      </div></li>
    ))}
  </ul>
);

interface Target { id: string; period: string; title: string; method: string }

function FiledForm({ kit, targets, today, filed, onFile, who }: { kit: Kit; targets: Target[]; today: string; filed: ReadonlySet<string>; onFile: KitProps["onFile"]; who: Who }) {
  const open = targets.filter((t) => !filed.has(deadlineKey(t)));
  const [picked, setPicked] = useState<string[]>(() => open.map(deadlineKey));
  const [confirmation, setConfirmation] = useState("");
  const [amount, setAmount] = useState("");
  const [filedOn, setFiledOn] = useState(today);
  const [method, setMethod] = useState(targets[0]?.method ?? "");
  const [review, setReview] = useState(false);
  const [errs, setErrs] = useState<string[]>([]);

  if (open.length === 0) return <p role="status">Recorded as filed. The deadline turns done within the hour; tap Refresh later.</p>;
  if (kit.blocked.length > 0) return <p className="late">This kit is blocked, so it cannot be recorded as filed yet.</p>;

  const chosen = open.filter((t) => picked.includes(deadlineKey(t)));
  const inputs: FilingInput[] = chosen.map((t) => ({ id: t.id, period: t.period, confirmation, amount, filedOn, method }));
  const problems = (): string[] => (chosen.length === 0 ? ["Pick at least one item."] : [...new Set(inputs.flatMap(validateFiling))]);
  const toReview = () => { const p = problems(); setErrs(p); if (p.length === 0) setReview(true); };
  return (
    <div className="form">
      {open.length > 1 && (
        <fieldset className="field"><legend>Record for</legend>
          {open.map((t) => {
            const k = deadlineKey(t);
            return <label key={k} className="check"><input type="checkbox" checked={picked.includes(k)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, k] : p.filter((x) => x !== k)))} />{t.title}</label>;
          })}
        </fieldset>
      )}
      <label className="field">Confirmation number<input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" spellCheck={false} /></label>
      <label className="field">Amount paid or reported, optional<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" autoComplete="off" /></label>
      <label className="field">Filed on<input type="date" value={filedOn} onChange={(e) => setFiledOn(e.target.value)} /></label>
      <label className="field">Method<input value={method} onChange={(e) => setMethod(e.target.value)} autoComplete="off" /></label>
      {errs.map((e) => <p key={e} className="late" role="alert">{e}</p>)}
      <div className="acts"><Act onClick={toReview}>Review</Act></div>
      {review && (
        <Sheet title={kit.title} cta="Record as filed" tone="record" onClose={() => setReview(false)}
          onGo={() => onFile(inputs.map((i) => filingRow(i, who)), chosen.map(deadlineKey))}>
          <p>Record {chosen.map((t) => t.title).join(" and ")} as filed?</p>
          <div className="ledger">
            <Sum label="For" value={chosen.map((t) => `${t.id} ${t.period}`).join(", ")} />
            <Sum label="Confirmation" value={confirmation.trim()} />
            <Sum label="Amount" value={amount.trim() ? money(Number(amount.replace(/[$,]/g, ""))) : "none"} />
            <Sum label="Filed on" value={dayLabel(filedOn.trim())} />
            <Sum label="Method" value={method.trim() || "not given"} />
          </div>
          <p className="quiet">This only records that you filed it, so the deadline can turn done. The app files nothing.</p>
        </Sheet>
      )}
    </div>
  );
}

function Detail({ kit, deadlines, today, filed, onFile, who, onBack }: { kit: Kit; onBack: () => void } & Pick<KitProps, "deadlines" | "today" | "filed" | "onFile" | "who">) {
  const found = deadlinesForKit(kit, deadlines), failing = failingTies(kit).length, first = found.find((d) => d.due && d.state !== "done" && !filed.has(deadlineKey(d)));
  const targets: Target[] = found.length > 0
    ? found.map((d) => ({ id: d.id, period: d.period, title: d.title, method: d.method }))
    : [{ id: kit.id, period: kit.period, title: kit.title, method: "" }];
  return (
    <Fenced.Provider value={who !== "Wade"}>
      <article className="kit">
        <button type="button" className="back" onClick={onBack}>All kits</button>
        {who !== "Wade" && <p className="quiet">For Wade</p>}
        <h1 className="t-page">{kit.title}, {kit.period}</h1>
        <p className="say"><span className={kit.status === "check" || kit.status === "blocked" ? "late" : ""}>{STATUS[kit.status]}</span>{first && first.daysLeft !== null && <> <span className={first.daysLeft < 0 ? "late" : ""}>{dueWords(first.due, first.daysLeft)}.</span></>} Type these into the portal yourself. The app files nothing; it only holds the figures to copy and records that you filed.</p>
        {kit.blocked.map((b) => <p key={b} className="late">Blocked: {stop(b)}</p>)}
        {kit.verify.map((v) => <p key={v} className="say">To verify: {stop(v)}</p>)}
        {kit.portal && /^https?:\/\//.test(kit.portal) && <p><Out href={kit.portal}>Open the portal</Out></p>}
        <div className="cols even">
          <div>
            {kit.fields.length > 0 && (
              <div className="figs lined"><h2 className="t-group"><span>The form</span></h2>
                {kit.fields.map((f) => <FigRow key={f.order + f.line} line={f.line} label={f.label} sub={f.source} value={f.display || "-"} copy={f.copy || undefined} />)}
              </div>
            )}
            {kit.ties.length > 0 && <div className="group"><h2 className="t-group"><span>Tie-outs</span><span className={failing ? "late" : "quiet"}>{failing ? `${failing} failing` : "all pass"}</span></h2><Ties ties={kit.ties} /></div>}
          </div>
          <div className="group">
            <h2 className="t-group"><span>Filed</span></h2>
            <p className="t-small quiet">{targets.map((t) => `${t.title} (${t.id}, ${[t.period, methodWords({ method: t.method, level: "" })].filter(Boolean).join(", ")})`).join("; ")}</p>
            <FiledForm key={deadlineKey(kit)} kit={kit} targets={targets} today={today} filed={filed} onFile={onFile} who={who} />
          </div>
        </div>
      </article>
    </Fenced.Provider>
  );
}

export function KitScreen({ kits, selected, onSelect, work, who, ...rest }: KitProps) {
  if (kits.length === 0) return <Head title="Filing kits"><p>Filing kits have not been published yet. They appear here after the next publish.</p></Head>;
  const open = selected ? kits.find((k) => deadlineKey(k) === selected) : undefined;
  if (open) return <Detail kit={open} who={who} onBack={() => onSelect(null)} {...rest} />;
  const ties = yearEndTies(kits);
  return (
    <>
      <WorkPage who={who} work={work} screen="kits" head={<Head title="Filing kits"><p>Every figure for a filing, in form order, to copy. You type them into the portal, then record the confirmation here.</p></Head>} />
      {ties.length > 0 && (
        <section className="numbers">
          {ties.map((k) => { const n = failingTies(k).length; return <div key={deadlineKey(k)}><h2 className="t-section">Year-end tie-outs, {k.period}</h2><p className={"tight " + (n ? "late" : "quiet")}>{n ? `${plural(n, "tie-out")} failing.` : "All pass."}</p><Ties ties={k.ties} /></div>; })}
        </section>
      )}
    </>
  );
}
