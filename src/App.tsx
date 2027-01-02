import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ActionsContext, type Actions, type Ask } from "./components/actions.ts";
import { MenuScreen, Shell, type Screen, type ShellProps } from "./components/Shell.tsx";
import { Sheets } from "./components/Sheets.tsx";
import { startFeedback } from "./feedback.ts";
import { NamesContext } from "./components/NamesContext.tsx";
import { loadNameMap, makeLabeler, namesEnabled, namesForcedOff, NO_NAMES, saveNamesPref, savedNamesPref, type NameMap } from "./lib/names.ts";
import { clientIdConfigured, getToken, signIn, signOut } from "./lib/auth.ts";
import type { Deadline } from "./lib/deadlines.ts";
import { checkOffRow, type CheckOff } from "./lib/filings.ts";
import {
  demoActive, demoInvoiceDetail, demoLinksFor, demoFails, demoFakeNames, demoMatchesFor, demoMileage, demoOnboardingFor, demoOutboxFor, demoOutboxOn, demoRequestFailed, demoSave, demoTabsFor, demoUpcomingFor, demoWeekFor, demoWho,
} from "./lib/demo.ts";
import { parseInvoiceDetail, type InvoiceDetail } from "./lib/invoiceDetail.ts";
import { buildModel } from "./lib/model.ts";
import { homeFirstRow, parseMileage, type MileageData } from "./lib/mileage.ts";
import { NO_LINKS, parseLinks, type LinksData } from "./lib/links.ts";
import { newClientRow, type NewClient } from "./lib/newClient.ts";
import { parseOutbox, sendRow, type MarkAction, type OutboxItem, type OutboxRequest, type SendAction } from "./lib/outbox.ts";
import { NO_FILTER, parseMatches, type ArItem, type Decision, type Match, type MatchChoice, type Tx, type TxFilter } from "./lib/parse.ts";
import { parseOnboarding, type OnboardingRow } from "./lib/onboarding.ts";
import { pacificToday, parseUpcoming, type UpcomingRow } from "./lib/upcoming.ts";
import { parseWeek, type Plan } from "./lib/week.ts";
import { approvalRow, type ApprovalAction, type PayrollRun } from "./lib/payroll.ts";
import { AuthExpiredError, createReader, decisionRow, matchDecisionRow, type Tabs } from "./lib/sheets.ts";
import { getWho, setWho, type Who } from "./lib/who.ts";
import { buildWork, deadlineKey } from "./lib/work.ts";
import { BooksScreen } from "./screens/BooksScreen.tsx";
import { ClientsScreen } from "./screens/ClientsScreen.tsx";
import { DueScreen } from "./screens/DueScreen.tsx";
import { InvoicesScreen } from "./screens/InvoicesScreen.tsx";
import { KitScreen } from "./screens/KitScreen.tsx";
import { MileageScreen } from "./screens/MileageScreen.tsx";
import { PayrollScreen } from "./screens/PayrollScreen.tsx";
import { ReportsScreen } from "./screens/ReportsScreen.tsx";
import { SignIn, WhoIsThis } from "./screens/EntryScreens.tsx";
import { TodayScreen } from "./screens/TodayScreen.tsx";

const reader = createReader(getToken);
const MILEAGE_FROM = "1/1/2027"; // the app is the mileage source from this date; Stride before it
const SEARCH = window.location.search;

// What the live region says once something is recorded. The item itself moves from Needs you to Waiting.
const SAID: Record<Ask["k"], string> = {
  create: "Requested. The invoice moved to Waiting.", send: "Approved. The email moved to Waiting and goes out within a minute.", closeout: "Closed without emailing. The invoice moved to Waiting.",
  mark: "Recorded. The invoice moved to Waiting.", match: "Recorded. The deposit moved to Waiting.", check: "Recorded. The deadline moved to Closed.", run: "Recorded. The payroll run updates within the hour.", book: "Saved. The line moved to Waiting.",
  link: "Saved. Tap Refresh in about a minute.", unlink: "Undo saved. Tap Refresh in about a minute.", newClient: "Saved. They are on the client sheet in about a minute.", drop: "Saved. Tap Refresh in about a minute.",
};

export function App() {
  const demo = demoActive(SEARCH); // dev server only: fixtures, no sign-in
  const [who, setWhoState] = useState<Who | null>(demo ? demoWho(SEARCH) : getWho());
  const [signedIn, setSignedIn] = useState(demo);
  const [tabs, setTabs] = useState<Tabs | null>(demo ? demoTabsFor(SEARCH, pacificToday()) : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState<Screen>("today");
  const [filter, setFilter] = useState<TxFilter>(NO_FILTER);
  const [ask, setAsk] = useState<Ask | null>(null); // the open question, one at a time
  const [mail, setMail] = useState<string | null>(null); // the invoice whose email is being read
  const [draft, setDraft] = useState<string | null>(null); // the no-email draft invoice being reviewed
  const [land, setLand] = useState(""); // where on the next screen to land (a kind of work), "" for the top
  const [todayVisit, setTodayVisit] = useState(0); // each press of Today starts that screen fresh, on its Today view
  const [said, setSaid] = useState("");
  const [sent, setSent] = useState<Decision[]>([]); // this session only, memory
  const [kitSel, setKitSel] = useState<string | null>(null); // open filing kit (Id|Period)
  const [approvalSent, setApprovalSent] = useState<{ action: ApprovalAction; fingerprint: string } | null>(null); // this session, memory
  const [filed, setFiled] = useState<ReadonlySet<string>>(new Set()); // "Id|Period" recorded this session, memory
  // ?names=off (AI/test tooling) forces names off for this page load and hides the toggle. Demo with &fake=1 shows invented names.
  const [fake] = useState(() => demoFakeNames(SEARCH));
  const forcedOff = namesForcedOff(SEARCH) && !fake;
  const [namesPref, setNamesPref] = useState(() => (demo ? true : savedNamesPref()));
  const namesOn = fake ? namesPref : namesEnabled(SEARCH, namesPref);
  const [nameMap, setNameMap] = useState<NameMap>(NO_NAMES); // code -> display name, memory only

  useEffect(() => {
    let live = true;
    if (demo || !signedIn || !namesOn) { setNameMap(fake && namesOn ? fake : NO_NAMES); return; }
    loadNameMap(namesOn, () => reader.readCustomerCodes(), () => reader.readClientRoster())
      .then((m) => { if (live) setNameMap(m); })
      .catch(() => { if (live) setNameMap(NO_NAMES); }); // codes shown on any failure
    return () => { live = false; };
  }, [demo, fake, signedIn, namesOn]);
  // Invoice emails (recipients and text) are read like names: names on only, memory only. Demo uses made-up fixtures.
  const [outbox, setOutbox] = useState<OutboxItem[] | null>(null);
  const [requested, setRequested] = useState<ReadonlyMap<string, OutboxRequest>>(() => new Map(demoRequestFailed(SEARCH) ? [["9101", "SEND"]] : [])); // this session only, by invoice number
  const [askedAt, setAskedAt] = useState<ReadonlyMap<string, number>>(() => new Map(demoRequestFailed(SEARCH) ? [["9101", Date.now() - 600_000], ["V-demo-1", Date.now() - 600_000]] : [])); // when, by invoice number or App Upcoming key
  const asked = (key: string) => setAskedAt((a) => new Map(a).set(key, Date.now()));
  // Expected invoices (App Upcoming, codes only): read with names on or off, on its own so a missing tab is just empty.
  const [upcoming, setUpcoming] = useState<UpcomingRow[] | null>(!demo ? [] : demoFails(SEARCH, "visits") ? null : parseUpcoming(demoUpcomingFor(SEARCH, pacificToday())));
  const [invoiceDetail, setInvoiceDetail] = useState<ReadonlyMap<string, InvoiceDetail>>(() => (demo ? parseInvoiceDetail(demoInvoiceDetail()) : new Map()));
  const loadInvoiceDetail = useCallback(async () => {
    if (demo || !signedIn) return;
    try { setInvoiceDetail(parseInvoiceDetail(await reader.readInvoiceDetail())); }
    catch { setInvoiceDetail(new Map()); }
  }, [demo, signedIn]);
  useEffect(() => { void loadInvoiceDetail(); }, [loadInvoiceDetail]);
  const [requestedVisits, setRequestedVisits] = useState<ReadonlySet<string>>(() => new Set(demoRequestFailed(SEARCH) ? ["V-demo-1"] : [])); // App Upcoming keys, this session
  const [marked, setMarked] = useState<ReadonlyMap<string, MarkAction>>(new Map()); // invoice number -> action, this session
  // Lists read on their own that did not load. A failed read keeps what was there and says so; a missing tab is just empty.
  const [failed, setFailed] = useState<{ matches: boolean; onboarding: boolean; mileage: boolean }>({ matches: demoFails(SEARCH, "deposits"), onboarding: demoFails(SEARCH, "clients"), mileage: demoFails(SEARCH, "mileage") });
  const fail = (k: "matches" | "onboarding" | "mileage", v: boolean) => setFailed((f) => ({ ...f, [k]: v }));
  // Proposed deposit matches (App Matches, codes only): read on its own, null when the tab is missing.
  const [matches, setMatches] = useState<Match[] | null>(demo && !demoFails(SEARCH, "deposits") ? parseMatches(demoMatchesFor(SEARCH, pacificToday())) : null);
  const [matchAnswers, setMatchAnswers] = useState<ReadonlyMap<string, MatchChoice>>(new Map()); // this session, by Match id
  const loadMatches = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readMatches(); setMatches(g ? parseMatches(g) : null); fail("matches", false); }
    catch { setMatches(null); fail("matches", true); }
  }, [demo, signedIn]);
  useEffect(() => { void loadMatches(); }, [loadMatches]);
  // Clients that need a person (App Onboarding, codes only): null when the tab is missing.
  const [onboarding, setOnboarding] = useState<OnboardingRow[] | null>(demo && !demoFails(SEARCH, "clients") ? parseOnboarding(demoOnboardingFor(SEARCH)) : null);
  const loadOnboarding = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readOnboarding(); setOnboarding(g ? parseOnboarding(g) : null); fail("onboarding", false); }
    catch { setOnboarding(null); fail("onboarding", true); }
  }, [demo, signedIn]);
  useEffect(() => { void loadOnboarding(); }, [loadOnboarding]);
  // Who an unlinked calendar event can be linked to, and what was answered (App Links, codes only): read with the visits.
  const [links, setLinks] = useState<LinksData>(() => (demo ? parseLinks(demoLinksFor(SEARCH, pacificToday())) : NO_LINKS));
  const [plan, setPlan] = useState<Plan | null>(() => (demo ? parseWeek(demoWeekFor(SEARCH, pacificToday())) : null)); // App Week, codes only
  const [answered, setAnswered] = useState<ReadonlyMap<string, "LINK" | "SKIP" | "PROSPECT" | "DROP" | "UNLINK">>(new Map()); // this session, by App Upcoming key (DROP: by code)
  const loadUpcoming = useCallback(async () => {
    if (demo || !signedIn) return;
    try { setUpcoming(parseUpcoming(await reader.readUpcoming())); }
    catch { setUpcoming(null); }
    try { const g = await reader.readLinks(); setLinks(g ? parseLinks(g) : NO_LINKS); }
    catch { setLinks(NO_LINKS); }
    try { setPlan(parseWeek(await reader.readWeek())); }
    catch { setPlan(null); }
  }, [demo, signedIn]);
  useEffect(() => { void loadUpcoming(); }, [loadUpcoming]);
  // Mileage per upcoming visit and each patient's settings (App Mileage, codes only): null until Python publishes it.
  const [mileage, setMileage] = useState<MileageData | null>(demo && !demoFails(SEARCH, "mileage") ? parseMileage(demoMileage(pacificToday())) : null);
  const loadMileage = useCallback(async () => {
    if (demo || !signedIn) return;
    try { const g = await reader.readMileage(); setMileage(g ? parseMileage(g) : null); fail("mileage", false); }
    catch { setMileage(null); fail("mileage", true); }
  }, [demo, signedIn]);
  useEffect(() => { void loadMileage(); }, [loadMileage]);
  const [outboxNote, setOutboxNote] = useState("");
  const loadOutbox = useCallback(async () => {
    if (demo) {
      const down = demoFails(SEARCH, "emails"), on = demoOutboxOn(SEARCH, namesOn);
      setOutbox(on && !down ? parseOutbox(demoOutboxFor(SEARCH, pacificToday())) : null);
      setOutboxNote(on && down ? "The email previews could not load. Tap Refresh to try again." : "");
      return;
    }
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
  const toggleNames = () => { const next = !namesPref; setNamesPref(next); if (!demo) saveNamesPref(next); };

  const load = useCallback(async (force: boolean) => {
    if (demo) return; // nothing to read again
    setBusy(true); setError("");
    try {
      setTabs(await reader.read(force));
      if (force) await Promise.all([loadOutbox(), loadUpcoming(), loadInvoiceDetail(), loadMatches(), loadOnboarding(), loadMileage()]);
    } catch (e) {
      if (e instanceof AuthExpiredError) { setSignedIn(false); setTabs(null); }
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally { setBusy(false); }
  }, [demo, loadOutbox, loadUpcoming, loadInvoiceDetail, loadMatches, loadOnboarding, loadMileage]);

  // Reload when the page becomes visible again after more than 30 s (nothing in demo mode).
  const hiddenAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (demo || !signedIn) return;
    const onVisibility = () => {
      if (document.hidden) { hiddenAtRef.current = Date.now(); return; }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (hiddenAt !== null && Date.now() - hiddenAt > 30_000) void load(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [demo, signedIn, load]);

  // While a DRAFT_VISIT request is still pending, reload every 30 s for at most 5 minutes.
  useEffect(() => {
    if (demo || !signedIn || requestedVisits.size === 0 || !upcoming) return;
    // Timed from the tap, not from this effect: each reload runs the effect again.
    const pending = () => upcoming.some((r) => r.state === "READY" && requestedVisits.has(r.key) && Date.now() - (askedAt.get(r.key) ?? 0) < 5 * 60_000);
    if (!pending()) return;
    const timer = window.setInterval(() => { if (pending()) void load(true); else window.clearInterval(timer); }, 30_000);
    return () => window.clearInterval(timer);
  }, [demo, signedIn, requestedVisits, askedAt, upcoming, load]);

  const doSignIn = async () => {
    setError("");
    try { await signIn(); setSignedIn(true); await load(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed"); }
  };
  const doSignOut = () => { signOut(); reader.clear(); setNameMap(NO_NAMES); setTabs(null); setSignedIn(false); setSent([]); setOutbox(null); setRequested(new Map()); setApprovalSent(null); setFiled(new Set()); setUpcoming([]); setInvoiceDetail(new Map()); setLinks(NO_LINKS); setPlan(null); setAnswered(new Map()); setRequestedVisits(new Set()); setAskedAt(new Map()); setMarked(new Map()); setMatches(null); setOnboarding(null); setMatchAnswers(new Map()); setMileage(null); setAsk(null); setMail(null); setDraft(null); setFailed({ matches: false, onboarding: false, mileage: false }); };

  // Feedback: started once signed in, so a note saved while signed out is sent now. Demo sends nothing.
  const [feedback, setFeedback] = useState<ReturnType<typeof startFeedback> | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const widget = startFeedback(async (row) => { if (!demo) await reader.appendFeedback(row); }, getWho);
    setFeedback(widget);
    void widget.flush();
  }, [signedIn, demo]);

  const model = useMemo(() => (tabs ? buildModel(tabs, pacificToday(), sent) : null), [tabs, sent]);

  // Every write: one appended row. Demo writes nothing. An expired sign-in goes back to the sign-in page, which says why.
  const write = async (append: () => Promise<void>) => {
    if (demo) { await demoSave(SEARCH); return; }
    try { await append(); }
    catch (e) {
      if (e instanceof AuthExpiredError) { setAsk(null); setSignedIn(false); setTabs(null); setError("Your sign-in expired, so that was not saved. Sign in and try again."); }
      throw e;
    }
  };

  const saveDecision = async (tx: Tx, account: string, note: string) => {
    if (!who) return;
    const row = decisionRow(tx.entry, account, note, who);
    await write(() => reader.appendDecision(row));
    setSent((s) => [...s, { entry: row[0], account: row[1], note: row[2], who: row[3], when: row[4], status: "" }]);
  };

  // Every invoice request is one appended App Send row; the script in Julie's account acts on it. Demo writes nothing.
  const appendSend = (row: string[]) => write(() => reader.appendSend(row));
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
  // The new-client form goes straight to the New Clients tab; the script there does the rest.
  const addClient = async (c: NewClient) => {
    if (!who) return;
    if (demo) await demoSave(SEARCH);
    else await reader.appendNewClient(newClientRow(c, who, new Date()));
    setSaid(SAID.newClient);
  };
  // Calendar links and prospects: [Key or code, payload, LINK | SKIP | PROSPECT | DROP | UNLINK, Who, When]. The script in Julie's account does the linking.
  const answerLink = async (action: "LINK" | "SKIP" | "PROSPECT" | "DROP" | "UNLINK", key: string, payload: string) => {
    if (!who) return;
    await appendSend(sendRow(action, key, payload, who));
    setAnswered((m) => new Map(m).set(key, action));
    asked(key);
    setSaid(action === "UNLINK" ? SAID.unlink : action === "DROP" ? SAID.drop : SAID.link);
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
    await write(() => reader.appendDecision(matchDecisionRow(m.id, choice, "", who)));
    setMatchAnswers((a) => new Map(a).set(m.id, choice));
  };

  // "Went home first": one appended App Mileage Set row; the script recounts that day within the hour. Demo writes nothing.
  const saveHomeFirst = async (key: string, on: boolean) => {
    if (!who) return;
    await write(() => reader.appendMileageSet(homeFirstRow(key, on, who)));
  };

  // Payroll run approve or revoke: one appended row on App Approvals. The app pays and files nothing.
  const actOnPayroll = async (action: ApprovalAction, run: PayrollRun) => {
    if (!who) return;
    const row = approvalRow(action, run, who);
    await write(() => reader.appendApproval(row));
    setApprovalSent({ action, fingerprint: run.fingerprint });
  };

  // A filing recorded as done: one appended row per deadline item on App Filings, in order. Stops at the first failure.
  const recordFilings = async (rows: string[][], keys: string[]) => {
    const done: string[] = [];
    try {
      for (let i = 0; i < rows.length; i++) {
        await write(() => reader.appendFiling(rows[i]));
        done.push(keys[i]);
      }
    } finally {
      if (done.length) setFiled((f) => new Set([...f, ...done]));
    }
  };

  const today = pacificToday();
  const work = useMemo(() => (model ? buildWork({
    today, txs: model.txs, latest: model.latest, invoices: model.invoices, deadlines: model.deadlines, payroll: model.payroll, kits: model.kits,
    closeBlockers: model.summary.closeBlockers, upcoming, outbox, outboxNote, matches, matchesFailed: failed.matches, onboarding, onboardingFailed: failed.onboarding,
    requested, askedAt, requestedVisits, marked, matchAnswers, filed, approvalSent, links: links.links, clients: links.clients, noAddress: links.noAddress, answered,
  }) : null), [today, model, upcoming, outbox, outboxNote, matches, onboarding, failed, requested, askedAt, requestedVisits, marked, matchAnswers, filed, approvalSent, links, answered]);

  // Land where the link pointed (a group of work, opened if it is folded), else at the top.
  useLayoutEffect(() => {
    const to = land && (document.querySelector<HTMLElement>(`[data-at~="${land}"]`) ?? document.querySelector<HTMLElement>(".fence"));
    if (!to) { window.scrollTo({ top: 0, behavior: "instant" }); return; }
    for (let el: HTMLElement | null = to; el; el = el.parentElement) if (el instanceof HTMLDetailsElement) el.open = true;
    const fold = to.querySelector<HTMLDetailsElement>("details.theirs");
    if (fold) fold.open = true;
    to.scrollIntoView({ behavior: "instant" });
  }, [screen, land]);
  // A link that leaves its screen takes the focus with it: put it on the page, not nowhere.
  useEffect(() => { if (document.activeElement === document.body) document.querySelector("main")?.focus({ preventScroll: true }); }, [screen, mail]);

  if (!who) return <WhoIsThis onPick={(w) => { if (!demo) setWho(w); setWhoState(w); }} />;
  if (!signedIn || !model || !work) {
    return <SignIn who={who} busy={busy} error={error} configured={clientIdConfigured()} onSignIn={doSignIn}
      onOther={() => { setWhoState(null); try { localStorage.removeItem("ncpt.who"); } catch { /* ignore */ } }} />;
  }

  // Recorded this session: shows as done at once, before the next publish drops it.
  const deadlines = model.deadlines.map((d) => (filed.has(deadlineKey(d)) ? { ...d, state: "done" as const } : d));
  const checkOff = async (d: Deadline, mark: CheckOff, note: string) => {
    await recordFilings([checkOffRow(d, mark, note, who, today)], [deadlineKey(d)]);
  };

  const go = (s: Screen, at = "") => {
    setMail(null); setDraft(null); setKitSel(null); setLand(at);
    if (s === "tx") setFilter(NO_FILTER);
    if (s === "today") setTodayVisit((n) => n + 1);
    if (s === screen && !at) window.scrollTo({ top: 0 });
    setScreen(s);
  };
  const filterByCode = (code: string) => { go("tx"); setFilter({ ...NO_FILTER, code }); };
  const request = async (q: Exclude<Ask, { k: "book" | "check" | "link" | "unlink" | "drop" | "newClient" }>) => {
    if (q.k === "create") await draftVisit(q.row);
    else if (q.k === "send") await requestSend("SEND", q.item);
    else if (q.k === "closeout") await closeOut(q.item);
    else if (q.k === "mark") await markInvoice(q.invoice, q.action);
    else if (q.k === "match") await answerMatch(q.match, q.choice);
    else await actOnPayroll(q.action, q.run);
    if (q.k === "send" || q.k === "closeout") setMail(null); // never moves on to the next email by itself
    if (q.k === "mark") setDraft(null);
    setSaid(q.k === "mark" && q.action === "EMAIL_DRAFT" ? "Making the email draft. It appears in about a minute; tap Refresh." : SAID[q.k]);
  };

  const canEmail = !!upcoming?.some((r) => !!r.email);
  // Re-read the calendar: [Number, "", REBUILD] also rebuilds that draft; ["", "", REFRESH] only the visits.
  const refreshCalendar = async (number: string) => {
    if (!who) return;
    try { await appendSend(sendRow(number ? "REBUILD" : "REFRESH", number, "", who)); }
    catch (x) { setSaid(x instanceof Error ? x.message : "Could not save"); return; }
    setSaid("Reading the calendar again. This screen updates in about two minutes.");
    for (const ms of [75_000, 130_000]) window.setTimeout(() => { void load(true); }, ms);
  };

  const actions: Actions = {
    today, year: today.slice(0, 4), go, ask: (q) => { setSaid(""); setAsk(q); },
    readMail: (number) => { if (screen !== "ar") go("ar"); setDraft(null); setMail(number); if (!matchMedia("(min-width: 1000px)").matches) window.scrollTo({ top: 0, behavior: "instant" }); },
    reviewDraft: (number) => { if (screen !== "ar") go("ar"); setMail(null); setDraft(number); if (!matchMedia("(min-width: 1000px)").matches) window.scrollTo({ top: 0, behavior: "instant" }); },
    openKit: (k) => { go("kits"); setKitSel(deadlineKey(k)); },
    cancelSend: async (i) => { await requestSend("CANCEL", i); setSaid("Send cancelled. The email is back under Needs you."); },
    namesOn, forcedOff, turnNamesOn: () => { if (!namesOn) toggleNames(); },
    canEmail, refreshCalendar,
    mileage: mileage?.visits, invoiceDetail, clients: links.clients, latest: model.latest, accountNames: model.accountNames,
  };
  const shell: ShellProps = { screen, who, work, busy, namesOn, forcedOff, go, onRefresh: () => { void load(true); }, onNames: toggleNames, onFeedback: () => feedback?.open(), onSignOut: doSignOut };

  return (
    <NamesContext.Provider value={label}>
    <ActionsContext.Provider value={actions}>
      <Shell {...shell}>
        {error && <p className="late banner" role="alert">{error}</p>}
        {screen === "today" && <TodayScreen key={todayVisit} m={{ ...model, deadlines }} who={who} work={work} rows={upcoming} plan={plan} />}
        {screen === "ar" && <InvoicesScreen work={work} invoices={model.invoices} upcoming={upcoming} plan={plan} mail={mail} closeMail={() => { setMail(null); setLand("mails"); }} draft={draft} closeDraft={() => { setDraft(null); setLand("drafts"); }} />}
        {screen === "deadlines" && <DueScreen rows={deadlines} who={who} work={work} />}
        {screen === "payroll" && <PayrollScreen run={model.payroll} recorded={approvalSent} who={who} work={work} today={today} />}
        {screen === "kits" && (
          <KitScreen kits={model.kits} deadlines={model.deadlines} today={model.today} work={work} who={who} selected={kitSel}
            onSelect={(k) => { setKitSel(k); window.scrollTo({ top: 0, behavior: "instant" }); }} filed={filed} onFile={recordFilings} />
        )}
        {screen === "tx" && <BooksScreen m={model} who={who} work={work} filter={filter} setFilter={setFilter} />}
        {screen === "reports" && <ReportsScreen m={model} filterByCode={filterByCode} openInvoices={() => go("ar")} />}
        {screen === "clients" && <ClientsScreen m={model} />}
        {screen === "mileage" && <MileageScreen data={mileage} failed={failed.mileage} start={MILEAGE_FROM} year={today.slice(0, 4)} onHomeFirst={saveHomeFirst} />}
        {screen === "menu" && <MenuScreen {...shell} />}
      </Shell>
      {ask && (
        <Sheets ask={ask} accounts={model.accounts} onClose={() => setAsk(null)} onRequest={request} onLink={answerLink} onNewClient={addClient}
          onCheckOff={async (d, mark, note) => { await checkOff(d, mark, note); setSaid(SAID.check); }}
          onBook={async (tx, account, note) => { await saveDecision(tx, account, note); setSaid(SAID.book); }} />
      )}
      {createPortal(<p className="unseen" role="status" aria-live="polite">{said}</p>, document.body)}
    </ActionsContext.Provider>
    </NamesContext.Provider>
  );
}
