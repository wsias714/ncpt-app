// One day as a planner: the drive to each stop, the stop with its start and end, and the drive home.
import { clockWords } from "../lib/say.ts";
import { driveTime, driveWords, type PlanDay, type Stop } from "../lib/week.ts";
import { useLabel } from "./NamesContext.tsx";

const PROBLEM = { NO_ADDRESS: "No address on the calendar, so the drive is not counted", NO_ROUTE: "The map could not find this address" } as const;

function tight(s: Stop): string {
  if (s.free === null) return "";
  if (s.free < 0) return "Overlaps the stop before";
  return s.drive ? `Only ${driveTime(s.free)} to get there` : "";
}

export function DayPlan({ day, label: name }: { day: PlanDay; label: string }) {
  const label = useLabel();
  let driven = false;
  return (
    <ol className="plan" aria-label={name}>
      {day.stops.map((s, n) => {
        const warn = tight(s), leg = s.drive && s.drive.minutes > 0 ? s.drive : null, first = !driven;
        if (s.drive) driven = true;
        return (
          <li key={n}>
            {(leg || warn) && <p className="plan-drive">{leg && `${first ? "Drive from home" : "Drive"}: ${driveWords(leg)}`}{warn && <span className="late">{warn}</span>}</p>}
            <div className={"plan-stop" + (s.kind === "CANCELLED" ? " gone" : "")}>
              <span className="plan-time"><span>{clockWords(s.start)}</span><small>to {clockWords(s.end)}</small></span>
              <span className="plan-with">
                {s.codes.length ? s.codes.map((c) => <span key={c}>{label(c)}</span>)
                  : <span className="quiet">{s.kind === "UNLINKED" ? "Not linked to a client yet" : "Client with no code"}</span>}
                {s.codes.length > 1 && <small>Seen together, one stop</small>}
                {s.kind === "CANCELLED" && <small>The calendar says cancelled</small>}
                {s.problem && <small>{PROBLEM[s.problem]}</small>}
              </span>
            </div>
          </li>
        );
      })}
      {day.home && day.home.minutes > 0 && <li><p className="plan-drive">Drive home: {driveWords(day.home)}</p></li>}
    </ol>
  );
}
