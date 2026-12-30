import { WorkPage } from "../components/Parts.tsx";
import { Head } from "../components/ui.tsx";
import { dayLabel, nextDeadline, type Deadline } from "../lib/deadlines.ts";
import type { Work } from "../lib/work.ts";
import type { Who } from "../lib/who.ts";

export function DueScreen({ rows, who, work }: { rows: Deadline[]; who: Who; work: Work }) {
  const next = nextDeadline(rows);
  const head = <Head title="Due"><p>{rows.length ? "Tax, payroll and licenses, the next 90 days. The app files and pays nothing." : "Deadlines have not been published yet."}</p></Head>;
  return <WorkPage who={who} work={work} screen="deadlines" head={head} next={next ? `Next is ${next.title}, ${dayLabel(next.due)}.` : undefined} />;
}
