// Invoices: Julie's visits, emails, drafts and payments; Wade's deposits to OK. On a desktop the email being read sits
// beside the list; on a phone it is its own page. Nothing is chosen until someone chooses.
import { useActions } from "../components/actions.ts";
import { MailPreview } from "../components/MailPreview.tsx";
import { NeedsList } from "../components/Needs.tsx";
import { ClosedZone, Index, NeedsZone, NothingNeeds, Theirs, WaitingZone } from "../components/Parts.tsx";
import { ClosedList, WaitingList } from "../components/Rest.tsx";
import { Fenced, Head, useDesktop } from "../components/ui.tsx";
import { leadOf, otherLane, view, type EntryOf, type Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

/** The email being read, while it still needs an answer. */
export function openMail(work: Work, number: string | null): EntryOf<"mail"> | undefined {
  return work.entries.find((e): e is EntryOf<"mail"> => e.kind === "mail" && e.part === "needs" && !!e.item && e.number === number);
}

export function InvoicesScreen({ who, work, mail, closeMail }: { who: Who; work: Work; mail: string | null; closeMail: () => void }) {
  const a = useActions(), desktop = useDesktop();
  const mine = view(work, who, "ar"), theirs = view(work, otherLane(who), "ar"), julie = who === "Julie";
  const open = openMail(work, mail);
  const preview = open?.item && <Fenced.Provider value={open.lane !== who}><MailPreview key={open.number} e={open} item={open.item} onBack={closeMail} /></Fenced.Provider>;
  if (preview && !desktop) return preview;
  const miles = <div className="miles"><p className="t-small quiet">Mileage counts from filed visit notes.</p><button type="button" className="line" onClick={() => a.go("mileage")}>Mileage by day</button></div>;
  const nothing = !mine.needs.length && !mine.failures.length;
  const lead = open ? undefined : leadOf(mine); // the open email has the large name and the solid button, so the list has neither
  const showIndex = julie || !mine.empty;
  return (
    <div className="desk">
      <div className="list">
        <Head title="Invoices" />
        {showIndex && <Index v={mine} />}
        <NeedsZone n={mine.needs.length} said={showIndex}>
          {!julie && mine.empty ? <p className="t-name">Nothing here is yours, {who}.</p>
            : nothing ? <NothingNeeds who={who} /> : <NeedsList v={mine} lead={lead} screen="ar" current={open?.number} />}
          <Theirs v={theirs} screen="ar" current={open?.number}>{!julie && miles}</Theirs>
        </NeedsZone>
        {(julie || mine.waiting.length > 0) && <WaitingZone n={mine.waiting.length} late={mine.late}><WaitingList list={mine.waiting} screen="ar" failures={mine.failures} /></WaitingZone>}
        {(julie || mine.closed.length > 0) && <ClosedZone n={mine.closed.length}><ClosedList list={mine.closed} screen="ar" />{julie && miles}</ClosedZone>}
      </div>
      <div className="pane deskonly" aria-label="Email" role="region">{preview || <p className="blank">Choose an email to read it here.</p>}</div>
    </div>
  );
}
