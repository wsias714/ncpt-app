// The quarterly payroll run: its approval, what blocks it, the payments, and the figures to copy. The app pays and files nothing.
import { useContext } from "react";
import { useActions } from "../components/actions.ts";
import { WorkPage } from "../components/Parts.tsx";
import { Row } from "../components/Rest.tsx";
import { Act, Fenced, FigRow, Head } from "../components/ui.tsx";
import { dayLabel } from "../lib/deadlines.ts";
import { money } from "../lib/parse.ts";
import { approveBlockedWhy, blockers, canApproveRun, copyAmount, type ApprovalAction, type ApprovalState, type FilingLine, type PayrollRun } from "../lib/payroll.ts";
import { cap, clockWords, dueWords, plural, shortDay, stop } from "../lib/say.ts";
import type { Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

const STATE: Record<ApprovalState, string> = { none: "Not approved", stale: "Approval out of date", revoked: "Approval revoked", approved: "Approved" };
const FORM_TITLE: Record<string, string> = { "941": "Form 941", de9: "DE 9", de9c: "DE 9C" };

type Recorded = { action: ApprovalAction; fingerprint: string } | null;

function Status({ run, recorded, today }: { run: PayrollRun; recorded: Recorded; today: string }) {
  const a = useActions(), hers = useContext(Fenced);
  const fresh = recorded && recorded.fingerprint === run.fingerprint ? recorded : null; // recorded this session for this exact run
  const state = run.approval, can = canApproveRun(run), why = approveBlockedWhy(run);
  const showApprove = state !== "approved" && fresh?.action !== "APPROVE";
  const showRevoke = (state === "approved" || state === "stale") && fresh?.action !== "REVOKE";
  const settled = fresh && (fresh.action === "APPROVE" ? state === "approved" : state !== "approved" && state !== "stale");
  const left = run.runBy ? Math.round((Date.parse(run.runBy) - Date.parse(today)) / 86_400_000) : null;
  const amt = (k: string) => { const v = run.amounts.find((x) => x.key === k)?.amount; return v === undefined || v === null ? "" : money(v); };
  const cash = run.legs.find((l) => l.key === "cash_paycheck")?.expected;
  const parts = [["Gross", amt("gross")], ["cash paycheck", cash === undefined || cash === null ? amt("cash") : money(cash)], ["EFTPS", amt("eftps")], ["EDD", amt("edd")]].filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(", ");
  return (
    <div className={hers ? "item" : "lead"}>
      <h3 className={hers ? "t-name" : "t-lead"}>{STATE[state]}</h3>
      <p className="say">
        {state === "approved" ? <>{stop(run.approvalDetail)} </> : <>
          {run.runBy && left !== null && (left < 0 ? <span className="late">Was to run by {dayLabel(run.runBy)}, {plural(-left, "day")} late. </span> : <>Run by {dueWords(run.runBy, left).replace("Due ", "")}. </>)}
          {state === "stale" && <span className="late">The figures changed since this was approved. </span>}
          {state !== "none" && run.approvalDetail && stop(run.approvalDetail) + " "}</>}
        {parts && parts + "."}
      </p>
      {fresh && !settled && <p className="say" role="status">{fresh.action === "APPROVE" ? "Approval recorded." : "Revoke recorded."} This updates within the hour.</p>}
      {showApprove && (
        <>
          <Act kind="solid" disabled={!can} onClick={() => a.ask({ k: "run", action: "APPROVE", run })}>{state === "stale" ? "Approve again" : "Approve run"}</Act>
          {!can && why && <p className="late under">{stop(why)}</p>}
        </>
      )}
      {showRevoke && <div className="second"><Act kind="line" onClick={() => a.ask({ k: "run", action: "REVOKE", run })}>Revoke approval</Act></div>}
    </div>
  );
}

function Checks({ run }: { run: PayrollRun }) {
  const blocked = blockers(run), warn = run.checks.filter((c) => c.status === "warn"), ok = run.checks.filter((c) => c.status === "ok");
  if (!run.checks.length) return null;
  return (
    <div className="group">
      <h3 className="t-group"><span>Checks</span><span className={blocked.length ? "late" : "quiet"}>{blocked.length ? `${blocked.length} blocking` : "none blocking"}</span></h3>
      <ul className="wait">
        {blocked.map((c) => <Row key={c.id} name={<span className="late">{c.label}</span>} right={<span className="late">Blocks</span>} more={<span className="late">{cap(c.detail)}</span>} />)}
        {warn.map((c) => <Row key={c.id} name={c.label} right="To check" more={cap(c.detail)} />)}
        {ok.length > 0 && <Row name={`${ok.length}${blocked.length + warn.length ? " other" : ""} ${ok.length === 1 ? "check" : "checks"}`} right="OK">{ok.map((c) => <p key={c.id} className="check"><span>{c.label}</span><small>{cap(c.detail)}</small></p>)}</Row>}
      </ul>
    </div>
  );
}

function Filing({ lines }: { lines: FilingLine[] }) {
  const groups: { form: string; due: string; items: FilingLine[] }[] = [];
  for (const f of lines) {
    const form = FORM_TITLE[f.key.split(".")[0]] ?? f.key.split(".")[0], g = groups.find((x) => x.form === form);
    if (g) g.items.push(f); else groups.push({ form, due: f.due, items: [f] });
  }
  return <>{groups.map((g) => (
    <div key={g.form} className="figs">
      <h3 className="t-group"><span>{g.form}</span><span className="quiet">{g.due && `Due ${dayLabel(g.due)}`}</span></h3>
      {g.items.map((f) => {
        if (f.amount === null) return <FigRow key={f.key} label={f.label} value={f.detail.length <= 24 ? f.detail : ""} copy={f.detail && f.detail.length <= 24 ? f.detail : undefined} sub={f.detail.length > 24 ? f.detail : undefined} />;
        const count = /^number of employees/i.test(f.label);
        return <FigRow key={f.key} label={f.label} value={count ? String(f.amount) : money(f.amount)} copy={count ? String(f.amount) : copyAmount(f.amount)} sub={f.detail} />;
      })}
    </div>
  ))}</>;
}

export function PayrollScreen({ run, recorded, who, work, today }: { run: PayrollRun | null; recorded: Recorded; who: Who; work: Work; today: string }) {
  if (!run) return <Head title="Payroll run"><p>The quarter's payroll run has not been published yet. It appears here after the next publish.</p></Head>;
  const has = run.amounts.length > 0, cleared = run.legs.filter((l) => l.status === "matched").length;
  const head = (
    <Head title={`Payroll run ${run.ref}`}>
      <p>You make the payments and filings yourself. The app shows the figures to copy and records your approval.</p>
      {!run.trackerOk && <p className="late">{stop(run.trackerWhy || "The payroll tracker was not reachable at the last publish")} Nothing can be approved until it is.</p>}
      {!has && run.trackerOk && <p>This quarter's figures are not in the run sheet yet.</p>}
    </Head>
  );
  return (
    <>
      <WorkPage who={who} work={work} screen="payroll" head={head} cleared={run.legs.length ? `${cleared} of ${run.legs.length} cleared` : undefined}
        top={has ? () => <Status run={run} recorded={recorded} today={today} /> : undefined}
        list={(v) => ({ ...v, needs: v.needs.filter((e) => e.kind !== "run") })}
        after={has ? <Checks run={run} /> : undefined} />
      {(has || run.filing.length > 0) && (
        <section className="numbers">
          <h2 className="t-section">The figures</h2>
          <p className="quiet tight">Copy gives the plain number to type into a portal.{run.built && ` Run sheet built ${[shortDay(run.built), clockWords(run.built)].filter(Boolean).join(", ")}.`}</p>
          <div className="cols even">
            {has && <div className="figs"><h3 className="t-group"><span>Run amounts</span></h3>{run.amounts.map((x) => <FigRow key={x.key} label={x.label} value={x.amount === null ? "n/a" : money(x.amount)} copy={x.amount === null ? undefined : copyAmount(x.amount)} />)}</div>}
            {run.filing.length > 0 && <div><Filing lines={run.filing} /></div>}
          </div>
        </section>
      )}
    </>
  );
}
