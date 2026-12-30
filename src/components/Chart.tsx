// Hand-rolled SVG charts (no chart library), drawn at the column's real width so labels stay 15px. Two lines at most:
// --ink and --sea. Colors come from CSS variables, so light and dark work.
import { useState } from "react";
import { money, type ProfitPoint } from "../lib/parse.ts";
import { shortMonth } from "../lib/say.ts";
import { useWidth } from "./ui.tsx";

export interface Series { name: string; color: string; values: number[] }

const H = 180, PAD = { l: 0, r: 0, t: 10, b: 30 };
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mon = (ym: string) => MONTH_SHORT[Number(ym.slice(5, 7)) - 1] ?? ym;
/** Month labels: "Jul", with the year on January and on the first one when the chart spans years. */
const tick = (l: string, i: number, all: string[]): string => {
  if (!/^\d{4}-\d{2}$/.test(l)) return l;
  const spans = all[0].slice(0, 4) !== all[all.length - 1].slice(0, 4);
  return spans && (i === 0 || l.endsWith("-01")) ? `${mon(l)} ${l.slice(2, 4)}` : mon(l);
};

function extent(all: number[]): [number, number] {
  const lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  return hi === lo ? [lo, lo + 1] : [lo, hi];
}

function Frame({ labels, draw, legend, title, lo, hi, fmt = money }: {
  labels: string[]; draw: (w: number) => React.ReactNode; legend: Series[]; title: string; lo: number; hi: number; fmt?: (n: number) => string;
}) {
  const [ref, W] = useWidth<HTMLElement>();
  const step = (W - PAD.l - PAD.r) / Math.max(1, labels.length), every = Math.max(1, Math.ceil(54 / Math.max(1, step)));
  return (
    <figure className="chartbox" ref={ref}>
      <figcaption className="t-group">{title}</figcaption>
      {W > 0 && (
        <svg className="chart" width={W} height={H} role="img" aria-label={`${title}, ${labels[0] ?? ""} to ${labels[labels.length - 1] ?? ""}, from ${fmt(lo)} to ${fmt(hi)}`}>
          {draw(W)}
          {labels.map((l, i) => i % every === 0 && (
            <text key={l + i} x={i === 0 && step < 60 ? 0 : PAD.l + step * (i + 0.5)} y={H - 6} textAnchor={i === 0 && step < 60 ? "start" : "middle"}>{tick(l, i, labels)}</text>
          ))}
        </svg>
      )}
      <div className="key">
        {legend.length > 1 && legend.map((s) => <span key={s.name}><i style={{ borderColor: s.color }} />{s.name}</span>)}
        <span className="quiet">{fmt(lo)} to {fmt(hi)}</span>
      </div>
    </figure>
  );
}

const plot = (lo: number, hi: number) => (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
const Zero = ({ w, y }: { w: number; y: number }) => <line x1={0} x2={w} y1={y} y2={y} className="axis" />;

export function BarChart({ title, labels, series, fmt }: { title: string; labels: string[]; series: Series[]; fmt?: (n: number) => string }) {
  if (!labels.length) return null;
  const [lo, hi] = extent(series.flatMap((s) => s.values)), y = plot(lo, hi);
  return (
    <Frame labels={labels} legend={series} title={title} lo={lo} hi={hi} fmt={fmt} draw={(W) => {
      const step = W / labels.length, bw = Math.min(28, (step * 0.72) / series.length);
      return <>
        {labels.map((_, i) => series.map((s, k) => {
          const v = s.values[i] ?? 0;
          return <rect key={`${i}-${k}`} x={step * (i + 0.5) - (bw * series.length) / 2 + bw * k} y={Math.min(y(v), y(0))} width={Math.max(1, bw - 2)} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={s.color} />;
        }))}
        <Zero w={W} y={y(0)} />
      </>;
    }} />
  );
}

export function LineChart({ title, labels, series, fmt }: { title: string; labels: string[]; series: Series[]; fmt?: (n: number) => string }) {
  if (labels.length < 2) return null;
  const [lo, hi] = extent(series.flatMap((s) => s.values)), y = plot(lo, hi);
  return (
    <Frame labels={labels} legend={series} title={title} lo={lo} hi={hi} fmt={fmt} draw={(W) => {
      const step = W / labels.length;
      return <>
        <Zero w={W} y={y(0)} />
        {series.map((s) => <polyline key={s.name} fill="none" stroke={s.color} strokeWidth="1.75" strokeLinejoin="round" points={s.values.map((v, i) => `${(step * (i + 0.5)).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />)}
      </>;
    }} />
  );
}

const short = (n: number): string => {
  const a = Math.abs(n), sign = n < 0 ? "-" : "";
  return a >= 1000 ? `${sign}$${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : `${sign}$${Math.round(a)}`;
};

// Today's profit chart: two lines per month, with a zero line. The open month (if any) is the dashed last segment and
// a hollow marker. Tap or hover a month to read both values.
export function ProfitChart({ points, title }: { points: ProfitPoint[]; title: string }) {
  const [ref, full] = useWidth<HTMLElement>();
  const [sel, setSel] = useState<number | null>(null);
  if (points.length < 2) return <p className="quiet after">Not enough months to chart yet.</p>;
  const CW = Math.min(full, 640), CH = CW > 460 ? 236 : 196, P = { l: 6, r: 46, t: 24, b: 34 };
  const all = points.flatMap((p) => [p.before, p.after]), lo0 = Math.min(0, ...all), hi0 = Math.max(0, ...all), pad = (hi0 - lo0 || 1) * 0.06;
  const lo = lo0 < 0 ? lo0 - pad : 0, hi = hi0 + pad, last = points.length - 1, gap = (CW - P.l - P.r) / last;
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (CH - P.t - P.b), x = (i: number) => P.l + i * gap;
  const lines = [
    { key: "after" as const, name: "After owner pay", color: "var(--sea)" },
    { key: "before" as const, name: "Before owner pay", color: "var(--ink)" },
  ];
  const hasOpen = points[last].open, solidEnd = hasOpen ? last - 1 : last; // the last complete month
  const pts = (key: "before" | "after", from: number, to: number) => points.slice(from, to + 1).map((p, k) => `${x(from + k).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const every = Math.max(1, Math.ceil(40 / gap)), shown = sel === null ? null : points[sel];
  const same = (i: number) => Math.abs(points[i].before - points[i].after) < 1;
  // End labels keep 18px apart: the higher line's sits above, the lower one's below. Equal values get one label.
  const endY = (key: "before" | "after") => {
    const a = y(points[last].before), b = y(points[last].after), mid = (a + b) / 2, spread = Math.max(18, Math.abs(a - b)) / 2;
    return (key === "before") === (points[last].before >= points[last].after) ? mid - spread + 5 : mid + spread + 5;
  };
  return (
    <figure className="profit" ref={ref}>
      {full > 0 && (
        <svg className="chart" width={CW} height={CH} role="img" onMouseLeave={() => setSel(null)}
          aria-label={`${title}: ${points.map((p) => `${shortMonth(p.month)} before ${money(p.before)} after ${money(p.after)}${p.open ? " so far" : ""}`).join("; ")}`}>
          <line x1={0} x2={x(last)} y1={y(0)} y2={y(0)} className="axis" />
          {shown && <line x1={x(sel!)} x2={x(sel!)} y1={P.t} y2={CH - P.b} className="axis" />}
          {lines.map((l) => (
            <g key={l.key} fill="none" stroke={l.color} strokeWidth="1.75" strokeLinejoin="round">
              {solidEnd >= 1 && <polyline points={pts(l.key, 0, solidEnd)} />}
              {hasOpen && <polyline points={pts(l.key, solidEnd, last)} strokeDasharray="4 4" />}
              {(hasOpen || shown) && points.map((p, i) => (i === last && hasOpen) || i === sel ? <circle key={i} cx={x(i)} cy={y(p[l.key])} r="3.5" fill={p.open ? "var(--paper)" : l.color} /> : null)}
            </g>
          ))}
          <text x={0} y={Math.min(y(points[0].before), y(points[0].after)) - 10}>{short(Math.max(points[0].before, points[0].after))}</text>
          {!same(0) && <text x={0} y={Math.max(y(points[0].before), y(points[0].after)) + 20}>{short(Math.min(points[0].before, points[0].after))}</text>}
          {same(last) ? <text x={x(last) + 8} y={y(points[last].before) + 5}>{short(points[last].before)}</text>
            : lines.map((l) => <text key={l.key} x={x(last) + 8} y={endY(l.key)}>{short(points[last][l.key])}</text>)}
          {points.map((p, i) => (last - i) % every === 0 && <text key={p.month} x={i === 0 ? 0 : x(i)} y={CH - 10} textAnchor={i === 0 ? "start" : "middle"}>{mon(p.month)}</text>)}
          {points.map((p, i) => <rect key={"hit" + p.month} x={x(i) - gap / 2} y={0} width={gap} height={CH} fill="transparent" onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} />)}
        </svg>
      )}
      <div className="key">{[...lines].reverse().map((l) => <span key={l.key}><i style={{ borderColor: l.color }} />{l.name}</span>)}</div>
      <p className="t-small quiet readout" aria-live="polite">
        {shown ? <>{shortMonth(shown.month)}{shown.open ? ", so far" : ""}: before owner pay {money(shown.before)}, after owner pay {money(shown.after)}.</>
          : <>Tap a month to see both values.{hasOpen ? " Dashed: this month so far." : ""}</>}
      </p>
    </figure>
  );
}
