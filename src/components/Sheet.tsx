// One question, one button, a way back. From the bottom on a phone, from the right on a desktop. Focus moves in and stays
// in, Escape and the scrim close it, and focus goes back afterwards. While it is saving nothing can close it.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { stop } from "../lib/say.ts";
import { Fenced } from "./ui.tsx";

export interface SheetProps {
  title: string;
  children: ReactNode;
  cta?: string; // no button: there is nothing to do here but read
  tone?: "" | "danger" | "record"; // danger cannot be undone; record writes down something done elsewhere, so it is never solid
  disabled?: boolean; why?: string;
  back?: string;
  onGo?: () => Promise<void>;
  onClose: () => void;
}

const FOCUSABLE = "a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)";

export function Sheet({ title, children, cta, tone = "", disabled, why, back = "Back", onGo, onClose }: SheetProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const saving = useRef(false); // set at once, so a fast second tap cannot append a second row
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const leave = () => { if (!saving.current) close.current(); };

  useLayoutEffect(() => {
    const root = document.getElementById("root"), from = document.activeElement as HTMLElement | null;
    const over = document.documentElement.style.overflow;
    if (root) root.inert = true;
    document.documentElement.style.overflow = "hidden";
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); leave(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)], at = document.activeElement;
      if (!all.length || !box.current.contains(at)) { e.preventDefault(); (all[0] ?? box.current).focus(); return; }
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (root) root.inert = false;
      document.documentElement.style.overflow = over;
      // The item may have moved on (it leaves Needs you once answered): then focus goes to the page.
      const to = from && from !== document.body && from.isConnected ? from : document.querySelector("main");
      (to as HTMLElement | null)?.focus({ preventScroll: true });
      // An answered item can be removed in this same update, after it got the focus back.
      requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector("main")?.focus({ preventScroll: true }); });
    };
  }, []);

  const go = async () => {
    if (saving.current || !onGo) return;
    saving.current = true; setBusy(true); setErr("");
    try { await onGo(); saving.current = false; close.current(); }
    catch (e) { saving.current = false; setErr(e instanceof Error ? e.message : "Could not save"); setBusy(false); }
  };

  return createPortal(
    <Fenced.Provider value={false}>
      <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
        <div className="sheet" role="dialog" aria-modal="true" aria-label={title} aria-busy={busy} tabIndex={-1} ref={box}>
          <h2 className="t-section">{title}</h2>
          {children}
          {err && <p className="late" role="alert">{stop(err)}</p>}
          {cta && <button type="button" className={"solid " + tone} disabled={busy || disabled} onClick={go}>{busy ? "Saving..." : cta}</button>}
          {cta && disabled && why && <p className="t-small quiet">{why}</p>}
          <button type="button" className="line sheetback" disabled={busy} onClick={leave}>{back}</button>
        </div>
      </div>
    </Fenced.Provider>, document.body);
}
