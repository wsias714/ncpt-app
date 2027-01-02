// Invoices: Julie's visits, emails, drafts and payments; Wade's deposits to OK. On a desktop the email being read sits
// beside the list; on a phone it is its own page. Nothing is chosen until someone chooses.
import { useActions } from "../components/actions.ts";
import { DraftReview } from "../components/DraftReview.tsx";
import { MailPreview } from "../components/MailPreview.tsx";
import { NeedsList } from "../components/Needs.tsx";
import { ClosedZone, Index, NeedsZone, NothingNeeds, Theirs, WaitingZone } from "../components/Parts.tsx";
import { ClosedList, WaitingList } from "../components/Rest.tsx";
import { Fenced, Head, useDesktop } from "../components/ui.tsx";
import { leadOf, otherLane, view, type EntryOf, type View, type Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

/** The email being read, while it still needs an answer. */
export function openMail(work: Work, number: string | null): EntryOf<"mail"> | undefined {
  return work.entries.find((e): e is EntryOf<"mail"> => e.kind === "mail" && e.part === "needs" && !!e.item && e.number === number);
}

/** The no-email draft being reviewed, while it still needs an answer. */
export function openDraft(work: Work, number: string | null): EntryOf<"draft"> | undefined {
  return work.entries.find((e): e is EntryOf<"draft"> => e.kind === "draft" && e.part === "needs" && e.invoice.number === number);
}

export function InvoicesScreen({ who, work, mail, closeMail, draft, closeDraft }: { who: Who; work: Work; mail: string | null; closeMail: () => void; draft: string | null; closeDraft: () => void }) {
  const a = useActions(), desktop = useDesktop();
  const mine = view(work, who, "ar"), theirs = view(work, otherLane(who), "ar"), julie = who === "Julie";
  // Drafts awaiting review are shown directly above deposits for both users, never folded under "For Julie".
  const sharedDrafts = julie ? [] : theirs.needs.filter((e) => e.group === "drafts");
  const theirsRest: View = sharedDrafts.length ? { ...theirs, needs: theirs.needs.filter((e) => e.group !== "drafts") } : theirs;
  const needs = [...sharedDrafts, ...mine.needs];
  // `empty` was worked out without the shared drafts: left true, the screen says "Nothing here is yours" and hides them.
  const mineWithDrafts: View = { ...mine, empty: mine.empty && !sharedDrafts.length, needs: [...needs.filter((e) => e.group === "drafts"), ...needs.filter((e) => e.group !== "drafts")] };
  const open = openMail(work, mail);
  const openD = openDraft(work, draft);
  const preview = open?.item
    ? <Fenced.Provider value={open.lane !== who}><MailPreview key={open.number} e={open} item={open.item} onBack={closeMail} /></Fenced.Provider>
    : openD
      ? <DraftReview key={openD.invoice.number} e={openD} onBack={closeDraft} />
      : null;
  if (preview && !desktop) return preview;
  const miles = <div className="miles"><p className="t-small quiet">Mileage counts from filed visit notes.</p><button type="button" className="line" onClick={() => a.go("mileage")}>Mileage by day</button></div>;
  const nothing = !mineWithDrafts.needs.length && !mineWithDrafts.failures.length;
  const lead = open || openD ? undefined : leadOf(mineWithDrafts); // the open item has the large name and the solid button, so the list has neither
  const showIndex = julie || !mineWithDrafts.empty;
  const current = open?.number ?? openD?.invoice.number;
  return (
    <div className="desk">
      <div className="list">
        <Head title="Invoices" />
        {showIndex && <Index v={mineWithDrafts} />}
        <NeedsZone n={mineWithDrafts.needs.length} said={showIndex}>
          {!julie && mineWithDrafts.empty ? <p className="t-name">Nothing here is yours, {who}.</p>
            : nothing ? <NothingNeeds who={who} /> : <NeedsList v={mineWithDrafts} lead={lead} screen="ar" current={current} />}
          <Theirs v={theirsRest} screen="ar" current={current}>{!julie && miles}</Theirs>
        </NeedsZone>
        {(julie || mine.waiting.length > 0) && <WaitingZone n={mine.waiting.length} late={mine.late}><WaitingList list={mine.waiting} screen="ar" failures={mine.failures} /></WaitingZone>}
        {(julie || mine.closed.length > 0) && <ClosedZone n={mine.closed.length}><ClosedList list={mine.closed} screen="ar" />{julie && miles}</ClosedZone>}
      </div>
      <div className="pane deskonly" aria-label={openD ? "Review invoice" : "Email"} role="region">{preview || <p className="blank">Choose an invoice or email to read it here.</p>}</div>
    </div>
  );
}
