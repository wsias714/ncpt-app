// The small parts every screen shares. A boxed button always means the person holding the phone: inside the other
// person's work (`Fenced`) every action is underlined text, whatever it asks for.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { PERIODS, PERIOD_LABEL, type Period } from "../lib/parse.ts";

export const Fenced = createContext(false);

interface ActProps extends ButtonHTMLAttributes<HTMLButtonElement> { kind?: "solid" | "outline" | "line"; danger?: boolean }
export function Act({ kind = "outline", danger, className = "", ...rest }: ActProps) {
  const fenced = useContext(Fenced);
  return <button type="button" className={[fenced ? "line" : kind, danger ? "danger" : "", className].filter(Boolean).join(" ")} {...rest} />;
}

export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="line" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/** True from 1000px up: the rail, two columns, and the email beside the list. */
export function useDesktop(): boolean {
  const [wide, setWide] = useState(() => matchMedia("(min-width: 1000px)").matches);
  useEffect(() => {
    const q = matchMedia("(min-width: 1000px)"), on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return wide;
}

/** The element's real width, so charts draw at 1:1 and their labels stay 15px. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.floor(el.clientWidth));
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w];
}

/** Text tabs. The current one is bold with a heavier underline. */
export function TextTabs<T extends string>({ label, value, options, onChange, wrap, disabled }: {
  label: string; value: T; options: readonly (readonly [T, string, string?])[]; onChange: (v: T) => void; wrap?: boolean; disabled?: boolean;
}) {
  return (
    <div className={"periods" + (wrap ? " wrap" : "")} role="group" aria-label={label}>
      {options.map(([v, text, title]) => (
        <button key={v} type="button" aria-pressed={value === v} title={title} disabled={disabled} onClick={() => onChange(v)}><span>{text}</span></button>
      ))}
    </div>
  );
}
export function PeriodTabs<T extends string = Period>({ value, onChange, options }: { value: T; onChange: (p: T) => void; options?: readonly T[] }) {
  const words: Record<string, string> = { ...PERIOD_LABEL, ALL: "Every full month published" };
  return <TextTabs label="Time period" value={value} onChange={onChange} options={(options ?? (PERIODS as readonly string[] as readonly T[])).map((p) => [p, p === "ALL" ? "All" : p, words[p]] as const)} />;
}

// Copies exactly `value` (for pasting into a portal). Falls back to a hidden textarea when the Clipboard API is
// unavailable (non-secure context, old webview). Nothing is stored.
async function copyText(value: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(value); return true; } catch { /* fall through */ }
  try {
    const t = document.createElement("textarea");
    t.value = value; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  } catch { return false; }
}
export function Copy({ value, label, kind = "line", children = "Copy" }: { value: string; label: string; kind?: "solid" | "outline" | "line"; children?: ReactNode }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const click = async () => {
    setState((await copyText(value)) ? "done" : "fail");
    setTimeout(() => setState("idle"), 1500);
  };
  return <Act kind={kind} className="copy" onClick={click} aria-label={`Copy ${label}: ${value}`}>{state === "done" ? "Copied" : state === "fail" ? "Select it" : children}</Act>;
}

/** A statement row: label left, figure right, and Copy when there is something to paste. */
export function FigRow({ label, sub, value, copy, late, line }: { label: string; sub?: string; value: string; copy?: string; late?: boolean; line?: string }) {
  return (
    <div className="fig">
      {line !== undefined && <span className="no">{line}</span>}
      <span className={late ? "late" : ""}>{label}{sub && <small>{sub}</small>}</span>
      <span className="v">{value}</span>
      <span className="c">{copy && <Copy value={copy} label={line ? `${line} ${label}` : label} />}</span>
    </div>
  );
}

export const Sum = ({ label, value, cls = "", late }: { label: ReactNode; value: string; cls?: string; late?: boolean }) =>
  <div className={cls}><span>{label}</span><span className={"nowrap" + (late ? " late" : "")}>{value}</span></div>;

export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="head"><h1 className="t-page">{title}</h1>{children}</div>;
