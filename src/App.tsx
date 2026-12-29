import { useCallback, useEffect, useMemo, useState } from "react";
import { BookingSheet } from "./components/BookingSheet.tsx";
import { FeedbackLink } from "./components/FeedbackLink.tsx";
import { startFeedback } from "./feedback.ts";
import { NamesContext } from "./components/NamesContext.tsx";
import { loadNameMap, makeLabeler, namesEnabled, namesForcedOff, NO_NAMES, saveNamesPref, savedNamesPref, type NameMap } from "./lib/names.ts";
import { clientIdConfigured, getToken, signIn, signOut } from "./lib/auth.ts";
import type { Deadline } from "./lib/deadlines.ts";
import { checkOffRow, type CheckOff } from "./lib/filings.ts";
import { demoActive, demoMatchesFor, demoOutbox, demoOutboxOn, demoTabsFor, demoUpcomingFor } from "./lib/demo.ts";
import { buildModel } from "./lib/model.ts";
import { homeFirstRow, parseMileage, type MileageData } from "./lib/mileage.ts";
import { parseOutbox, sendRow, type MarkAction, type OutboxItem, type SendAction } from "./lib/outbox.ts";
import { matchesWaiting, NO_FILTER, parseMatches, type ArItem, type Decision, type Match, type MatchChoice, type Tx, type TxFilter } from "./lib/parse.ts";
import { parseOnboarding, type OnboardingRow } from "./lib/onboarding.ts";
import { pacificToday, parseUpcoming, type UpcomingRow } from "./lib/upcoming.ts";
import { approvalRow, type ApprovalAction, type PayrollRun } from "./lib/payroll.ts";
import { AuthExpiredError, createReader, decisionRow, matchDecisionRow, type Tabs } from "./lib/sheets.ts";
import { getWho, setWho, type Who } from "./lib/who.ts";
import { ClientsScreen } from "./screens/ClientsScreen.tsx";
import { DeadlinesScreen } from "./screens/DeadlinesScreen.tsx";
import { InvoicesScreen, type Requested } from "./screens/InvoicesScreen.tsx";
import { KitScreen } from "./screens/KitScreen.tsx";
import { MileageScreen } from "./screens/MileageScreen.tsx";
import { PayrollScreen } from "./screens/PayrollScreen.tsx";
import { ReportsScreen } from "./screens/ReportsScreen.tsx";
import { TodayScreen } from "./screens/TodayScreen.tsx";
import { TransactionsScreen } from "./screens/TransactionsScreen.tsx";

const reader = createReader(getToken);

// "payroll" and "kits" are reached from Deadlines and Today (the nav has no room for them at 390px); Deadlines stays lit.
// "mileage" is reached from Invoices (where Create invoice confirms a visit's miles); Invoices stays lit.
type Screen = "today" | "tx" | "clients" | "reports" | "ar" | "deadlines" | "payroll" | "kits" | "mileage";
const MILEAGE_FROM = "1/1/2027"; // the app is the mileage source from this date; Stride before it
// [screen, label, short label for a narrow phone nav]
const NAV: [Screen, string, string][] = [["today", "Today", "Today"], ["tx", "Transactions", "Txns"], ["clients", "Clients", "Clients"], ["reports", "Reports", "Reports"], ["ar", "Invoices", "Invoices"], ["deadlines", "Deadlines", "Due"]];

export function App() {
  const demo = demoActive(window.location.search); // dev server only: fixtures, no sign-in
  const [who, setWhoState] = useState<Who | null>(demo ? "Wade" : getWho());
  const [signedIn, setSignedIn] = useState(demo);
  const [tabs, setTabs] = useState<Tabs | null>(demo ? demoTabsFor(window.location.search, pacificToday()) : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState<Screen>("today");
  const [filter, setFilter] = useState<TxFilter>(NO_FILTER);
  const [booking, setBooking] = useState<Tx | null>(null);
  const [sent, setSent] = useState<Decision[]>([]); // this session only, memory
  const [kitSel, setKitSel] = useState<string | null>(null); // open filing kit (Id|Period)
  const [approvalSent, setApprovalSent] = useState<{ action: ApprovalAction; fingerprint: string } | null>(null); // this session, memory
  const [filed, setFiled] = useState<ReadonlySet<string>>(new Set()); // "Id|Period" recorded this session, memory
  // ?names=off (AI/test tooling) forces names off for this page load and hides the toggle.
  const forcedOff = namesForcedOff(window.location.search);
  const [namesPref, setNamesPref] = useState(() => savedNamesPref());
  const namesOn = namesEnabled(window.location.search, namesPref);
  const [nameMap, setNameMap] = useState<NameMap>(NO_NAMES); // code -> display name, memory only

  useEffect(() => {
    let live = true;
    if (!signedIn || !namesOn) { setNameMap(NO_NAMES); return; }
    loadNameMap(namesOn, () => reader.readCustomerCodes())
      .then((m) => { if (live) setNameMap(m); })
      .catch(() => { if (live) setNameMap(NO_NAMES); }); // codes shown on any failure
    return () => { live = false; };
  }, [signedIn, namesOn]);
  // Invoice emails (recipients and text) are read like names: names on only, memory only. Demo uses made-up fixtures.
  const [outbox, setOutbox] = useState<OutboxItem[] | null>(demo && demoOutboxOn(window.location.search, namesOn) ? parseOutbox(demoOutbox) : null);
  const [requested, setRequested] = useState<Requested>(new Map());
  const [askedAt, setAskedAt] = useState<ReadonlyMap<string, number>>(new Map()); // when, by invoice number or App Upcoming key
  const asked = (key: string) => setAskedAt((a) => new Map(a).set(key, Date.now()));
  // Expected invoices (App Upcoming, codes only): read with names on or off, on its own so a missing tab is just empty.
  const [upcoming, setUpcoming] = useState<UpcomingRow[] | null>(demo ? parseUpcoming(demoUpcomingFor(window.location.search, pacificToday())) : []);
  const [requestedVisits, setRequestedVisits] = useState<ReadonlySet<string>>(new Set()); // App Upcoming keys, this session
  const [marked, setMarked] = useState<ReadonlyMap<string, MarkAction>>(new Map()); // invoice number -> action, this session
  // Proposed deposit matches (App Matches, codes only): read on its own, null when the tab is missing or fails.
  const [matches, setMatches] = useState<Match[] | null>(demo ? parseMatches(demoMatchesFor(window.location.search, pacificToday())) : null);
  const [matchAnswers, setMatchAnswers] = useState<ReadonlyMap<string, MatchChoice>>(new Map()); // this session, by Match id
  const loadMatches = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readMatches(); setMatches(g ? parseMatches(g) : null); }
    catch { setMatches(null); }
  }, [demo, signedIn]);
  useEffect(() => { void loadMatches(); }, [loadMatches]);
  // Clients that need a person (App Onboarding, codes only): null when the tab is missing or fails.
  const [onboarding, setOnboarding] = useState<OnboardingRow[] | null>(null);
  const loadOnboarding = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readOnboarding(); setOnboarding(g ? parseOnboarding(g) : null); }
    catch { setOnboarding(null); }
  }, [demo, signedIn]);
  useEffect(() => { void loadOnboarding(); }, [loadOnboarding]);
  const loadUpcoming = useCallback(async () => {
    if (demo || !signedIn) return;
    try { setUpcoming(parseUpcoming(await reader.readUpcoming())); }
    catch { setUpcoming(null); }
  }, [demo, signedIn]);
  useEffect(() => { void loadUpcoming(); }, [loadUpcoming]);
  // Mileage per upcoming visit and each patient's settings (App Mileage, codes only): null until Python publishes it.
  const [mileage, setMileage] = useState<MileageData | null>(null);
  const loadMileage = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readMileage(); setMileage(g ? parseMileage(g) : null); }
    catch { setMileage(null); }
  }, [demo, signedIn]);
  useEffect(() => { void loadMileage(); }, [loadMileage]);
  const [outboxNote, setOutboxNote] = useState("");
  const loadOutbox = useCallback(async () => {
    if (demo) return;
    setOutboxNote("");
    if (!signedIn || !namesOn) { setOutbox(null); return; }
    try { setOutbox(parseOutbox(await reader.readOutbox())); }
    catch (e) {
      setOutbox(null);
      setOutboxNote(e instanceof Error && /expired/i.test(e.message)
        ? "Your sign-in expired, so the email previews could not load. Sign out, sign in again, then Refresh."
        : "The email previews could not load. Tap Refresh to try again.");
    }
  }, [demo, signedIn, namesOn]);
  useEffect(() => { void loadOutbox(); }, [loadOutbox]);
  const label = useMemo(() => makeLabeler(namesOn ? nameMap : NO_NAMES), [namesOn, nameMap]);
  const toggleNames = () => { const next = !namesPref; setNamesPref(next); saveNamesPref(next); };

  const load = useCallback(async (force: boolean) => {
    setBusy(true); setError("");
    try {
      setTabs(await reader.read(force));
      if (force) await Promise.all([loadOutbox(), loadUpcoming(), loadMatches(), loadOnboarding(), loadMileage()]);
    } catch (e) {
      if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); }
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally { setBusy(false); }
  }, [loadOutbox, loadUpcoming, loadMatches, loadOnboarding, loadMileage]);

  const doSignIn = async () => {
    setError("");
    try { await signIn(); setSignedIn(true); await load(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed"); }
  };
  const doSignOut = () => { signOut(); reader.clear(); setNameMap(NO_NAMES); setTabs(null); setSignedIn(false); setSent([]); setOutbox(null); setRequested(new Map()); setApprovalSent(null); setFiled(new Set()); setUpcoming([]); setRequestedVisits(new Set()); setAskedAt(new Map()); setMarked(new Map()); setMatches(null); setOnboarding(null); setMatchAnswers(new Map()); setMileage(null); };

  // Feedback: started once signed in, so a note saved while signed out is sent now. Demo sends nothing.
  const [feedback, setFeedback] = useState<ReturnType<typeof startFeedback> | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const widget = startFeedback(async (row) => { if (!demo) await reader.appendFeedback(row); }, getWho);
    setFeedback(widget);
    void widget.flush();
  }, [signedIn, demo]);

  const model = useMemo(() => (tabs ? buildModel(tabs, pacificToday(), sent) : null), [tabs, sent]);

  const saveDecision = async (tx: Tx, account: string, note: string) => {
    if (!who) return;
    const row = decisionRow(tx.entry, account, note, who);
    try { if (!demo) await reader.appendDecision(row); }
    catch (e) { if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); } throw e; }
    setSent((s) => [...s, { entry: row[0], account: row[1], note: row[2], who: row[3], when: row[4], status: "" }]);
  };

  // Every invoice request is one appended App Send row; the script in Julie's account acts on it. Demo writes nothing.
  const appendSend = async (row: string[]) => {
    try { if (!demo) await reader.appendSend(row); }
    catch (e) { if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); } throw e; }
  };
  const requestSend = async (action: "SEND" | "CANCEL", item: OutboxItem) => {
    if (!who) return;
    await appendSend(sendRow(action as SendAction, item.number, item.fingerprint, who));
    setRequested((r) => new Map(r).set(item.number, action));
    asked(item.number);
  };
  // No email: [Number, "", CLOSE_OUT, Who, When]. The script discards the Gmail draft and sets the invoice ISSUED.
  const closeOut = async (item: OutboxItem) => {
    if (!who) return;
    await appendSend(sendRow("CLOSE_OUT", item.number, "", who));
    setRequested((r) => new Map(r).set(item.number, "CLOSE_OUT"));
    asked(item.number);
  };
  // Tap to create: [Key, Fingerprint, DRAFT_VISIT, Who, When]. The button stays disabled for the session.
  const draftVisit = async (r: UpcomingRow) => {
    if (!who) return;
    await appendSend(sendRow("DRAFT_VISIT", r.key, r.fingerprint, who));
    setRequestedVisits((s) => new Set([...s, r.key]));
    asked(r.key);
  };
  // Mark sent / Mark issued / Void a draft with no email: [Number, "", action, Who, When].
  const markInvoice = async (i: ArItem, action: MarkAction) => {
    if (!who) return;
    await appendSend(sendRow(action, i.number, "", who));
    setMarked((m) => new Map(m).set(i.number, action));
  };

  // A deposit match answered: one appended App Decisions row, `match:<id>` + APPROVE or REJECT. Python validates it and
  // fills the Status column. The card stays answered for the session (a second tap cannot append a second row). Demo writes nothing.
  const answerMatch = async (m: Match, choice: MatchChoice) => {
    if (!who || matchAnswers.has(m.id)) return;
    try { if (!demo) await reader.appendDecision(matchDecisionRow(m.id, choice, "", who)); }
    catch (e) { if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); } throw e; }
    setMatchAnswers((a) => new Map(a).set(m.id, choice));
  };

  // "Went home first": one appended App Mileage Set row; the script recounts that day within the hour. Demo writes nothing.
  const saveHomeFirst = async (key: string, on: boolean) => {
    if (!who) return;
    try { if (!demo) await reader.appendMileageSet(homeFirstRow(key, on, who)); }
    catch (e) { if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); } throw e; }
  };

  // Payroll run approve or revoke: one appended row on App Approvals. The app pays and files nothing.
  const actOnPayroll = async (action: ApprovalAction, run: PayrollRun) => {
    if (!who) return;
    const row = approvalRow(action, run, who);
    try { if (!demo) await reader.appendApproval(row); }
    catch (e) { if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); } throw e; }
    setApprovalSent({ action, fingerprint: run.fingerprint });
  };

  // A filing recorded as done: one appended row per deadline item on App Filings, in order. Stops at the first failure.
  const recordFilings = async (rows: string[][], keys: string[]) => {
    const done: string[] = [];
    try {
      for (let i = 0; i < rows.length; i++) {
        if (!demo) await reader.appendFiling(rows[i]);
        done.push(keys[i]);
      }
    } catch (e) {
      if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); }
      throw e;
    } finally {
      if (done.length) setFiled((f) => new Set([...f, ...done]));
    }
  };

  if (!who) {
    return (
      <main className="center">
        <h1>Who is this?</h1>
        <p className="muted">Wade and Julie share one Google sign-in. This label is saved on this device and stamped on every change.</p>
        {(["Wade", "Julie"] as Who[]).map((w) => (
          <button key={w} className="btn big" onClick={() => { setWho(w); setWhoState(w); }}>{w}</button>
        ))}
      </main>
    );
  }

  if (!signedIn || !model) {
    return (
      <main className="center">
        <h1>NCPT Books</h1>
        <p className="muted">Hi {who}. Sign in with the NCPT Google account to read the books.</p>
        {!clientIdConfigured() && <p className="warn">Google client ID is not configured (VITE_GOOGLE_CLIENT_ID).</p>}
        <button className="btn big" onClick={doSignIn} disabled={busy || !clientIdConfigured()}>
          {busy ? "Loading..." : "Sign in with Google"}
        </button>
        {error && <p className="warn">{error}</p>}
        <button className="link" onClick={() => { setWhoState(null); try { localStorage.removeItem("ncpt.who"); } catch { /* ignore */ } }}>Not {who}?</button>
      </main>
    );
  }

  // Recorded this session: shows as done at once, before the next publish drops it.
  const deadlines = model.deadlines.map((d) => (filed.has(d.id + "|" + d.period) ? { ...d, state: "done" as const } : d));
  const checkOff = async (d: Deadline, mark: CheckOff, note: string) => {
    await recordFilings([checkOffRow(d, mark, note, who, pacificToday())], [d.id + "|" + d.period]);
  };

  const go = (s: Screen) => { setScreen(s); window.scrollTo(0, 0); };
  const goTx = (reviewOnly: boolean) => { setFilter({ ...NO_FILTER, reviewOnly }); go("tx"); };
  const filterByCode = (code: string) => { setFilter({ ...NO_FILTER, code }); go("tx"); };

  return (
    <NamesContext.Provider value={label}>
    <div className="shell">
      <header>
        <strong>NCPT Books</strong>
        <span className="muted">{who}</span>
        {forcedOff
          ? <span className="muted">Names off</span>
          : <button className="link" onClick={toggleNames} aria-pressed={namesOn}>Names {namesOn ? "on" : "off"}</button>}
        <button className="link" onClick={() => load(true)} disabled={busy}>{busy ? "..." : "Refresh"}</button>
        <FeedbackLink onOpen={() => feedback?.open()} />
        <button className="link" onClick={doSignOut}>Sign out</button>
      </header>
      {error && <p className="warn pad">{error}</p>}
      <main className="content">
        {screen === "today" && <TodayScreen m={{ ...model, deadlines }} openTx={setBooking} goUnpaid={() => go("ar")} goTransactions={goTx} goReports={() => go("reports")} goDeadlines={() => go("deadlines")} goPayroll={() => go("payroll")} matchCount={matches ? matchesWaiting(matches, matchAnswers, model.latest) : 0} onboarding={onboarding ?? []} visits={upcoming} upToday={pacificToday()} goInvoices={() => go("ar")} />}
        {screen === "tx" && <TransactionsScreen m={model} filter={filter} setFilter={setFilter} openTx={setBooking} />}
        {screen === "clients" && <ClientsScreen m={model} />}
        {screen === "deadlines" && (
          <DeadlinesScreen rows={deadlines} kits={model.kits} payroll={model.payroll} onCheckOff={checkOff}
            openKit={(k) => { setKitSel(k); go("kits"); }} openKits={() => { setKitSel(null); go("kits"); }} openPayroll={() => go("payroll")} />
        )}
        {screen === "payroll" && <PayrollScreen run={model.payroll} recorded={approvalSent} onAct={actOnPayroll} />}
        {screen === "kits" && (
          <KitScreen kits={model.kits} deadlines={model.deadlines} today={model.today} selected={kitSel} onSelect={(k) => { setKitSel(k); window.scrollTo(0, 0); }}
            filed={filed} onFile={recordFilings} who={who} />
        )}
        {screen === "reports" && <ReportsScreen m={model} filterByCode={filterByCode} openInvoices={() => go("ar")} />}
        {screen === "ar" && (
          <InvoicesScreen items={model.invoices} today={model.today} upcoming={upcoming} upToday={pacificToday()}
            requestedVisits={requestedVisits} onDraftVisit={draftVisit}
            mileage={mileage?.visits} goMileage={() => go("mileage")}
            outbox={outbox} outboxNote={outboxNote} requested={requested} askedAt={askedAt}
            onSend={(i) => requestSend("SEND", i)} onCancel={(i) => requestSend("CANCEL", i)} onCloseOut={closeOut}
            marked={marked} onMark={markInvoice}
            matches={matches} matchAnswers={matchAnswers} latest={model.latest} onMatchAnswer={answerMatch} />
        )}
        {screen === "mileage" && (
          <MileageScreen data={mileage} start={MILEAGE_FROM} onHomeFirst={saveHomeFirst} />
        )}
      </main>
      <nav>
        {NAV.map(([s, label, short]) => (
          <button key={s} className={screen === s || (s === "deadlines" && (screen === "payroll" || screen === "kits")) || (s === "ar" && screen === "mileage") ? "on" : ""} aria-label={label} onClick={() => (s === "tx" ? goTx(false) : go(s))}>
            <span className="full">{label}</span><span className="short">{short}</span>
          </button>
        ))}
      </nav>
      {booking && (
        <BookingSheet tx={booking} accounts={model.accounts} latest={model.latest.get(booking.entry)}
          onSave={(account, note) => saveDecision(booking, account, note)} onClose={() => setBooking(null)} />
      )}
    </div>
    </NamesContext.Provider>
  );
}
