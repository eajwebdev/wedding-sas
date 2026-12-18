import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "./api";

type Named = { name: string; visitors: number };
type Report = {
  today: number; yesterday: number; week: number; month: number; allTime: number; since: string | null; days: number;
  daily: { day: string; visitors: number }[]; pages: Named[]; sources: Named[];
  funnel: { visitors: number; create: number; signups: number };
};

const PAGE_NAMES: Record<string, string> = { home: "Home page (sample)", create: "Create page", login: "Sign-in page", invitation: "Couples' invitations (guests)" };
const SOURCE_NAMES: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", google: "Google", tiktok: "TikTok", youtube: "YouTube",
  direct: "Typed the address or a saved link", site: "Came from another page of the site", other: "Other websites",
};
const shortDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-PH", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
const people = (n: number) => `${n.toLocaleString("en-PH")} ${n === 1 ? "visitor" : "visitors"}`;
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "0%");

/** Owner only: unique visitors to the website. Each browser counts once in a period, however many pages it opened. */
export default function Visitors() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    const r = await api<Report>("owner/visits");
    if (!quiet) setLoading(false);
    if (!r.ok) { setError(`Could not refresh: ${r.message}`); return; }
    setError("");
    setReport(r.data);
    setUpdated(new Date());
  }, []);
  // Live: fresh numbers every 5 seconds while this is open and on screen, and at once on coming back to the page.
  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(true); };
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);

  if (!report) return <p className={error ? "d-error" : "d-hint"} role="status">{error || "Loading visitors…"}</p>;
  const stats: [string, number][] = [["Today", report.today], ["Yesterday", report.yesterday], ["Last 7 days", report.week], [`Last ${report.days} days`, report.month], ["All time", report.allTime]];
  const { funnel } = report;

  return <>
    <div className="d-couples-bar">
      <dl className="d-stats d-visit-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.toLocaleString("en-PH")}</dd></div>)}</dl>
      <div className="d-refresh">
        <span className="d-live" title="Updates every 5 seconds"><i /> Live</span>
        <button type="button" className="d-button" disabled={loading} onClick={() => load()}><RefreshCw size={15} className={loading ? "d-spin" : ""} /> {loading ? "Refreshing…" : "Refresh"}</button>
        {updated && <small>Updated {updated.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</small>}
      </div>
    </div>
    {error && <p className="d-error" role="alert">{error}</p>}

    <section className="d-card">
      <h3>Visitors per day</h3>
      <p className="d-hint">Last {report.days} days, Philippine time. Today's bar is still filling up.</p>
      <DailyChart daily={report.daily} />
      <details className="d-more">
        <summary>Show as a table</summary>
        <table className="d-visit-table">
          <thead><tr><th scope="col">Day</th><th scope="col">Visitors</th></tr></thead>
          <tbody>{[...report.daily].reverse().map((d) => <tr key={d.day}><td>{longDay.format(dayOf(d.day))}</td><td>{d.visitors}</td></tr>)}</tbody>
        </table>
      </details>
    </section>

    <section className="d-card">
      <h3>From visit to sign-up</h3>
      <p className="d-hint">Last {report.days} days.</p>
      <ol className="d-funnel">
        <li><strong>{funnel.visitors.toLocaleString("en-PH")}</strong><span>visited the website</span></li>
        <li><strong>{funnel.create.toLocaleString("en-PH")}</strong><span>opened the create page</span><small>{percent(funnel.create, funnel.visitors)} of visitors</small></li>
        <li><strong>{funnel.signups.toLocaleString("en-PH")}</strong><span>signed up</span><small>{percent(funnel.signups, funnel.visitors)} of visitors</small></li>
      </ol>
    </section>

    <div className="d-visit-pair">
      <section className="d-card">
        <h3>Where they came from</h3>
        <p className="d-hint">Last {report.days} days. Ads with <code>utm_source</code> in the link show under that name.</p>
        <Ranked rows={report.sources} names={SOURCE_NAMES} />
      </section>
      <section className="d-card">
        <h3>Pages they opened</h3>
        <p className="d-hint">Last {report.days} days. One visitor can open more than one kind of page.</p>
        <Ranked rows={report.pages} names={PAGE_NAMES} />
      </section>
    </div>

    <p className="d-hint">
      Each phone or computer counts once, however many times it comes back. Not counted: you, couples opening their own invitation,
      the dashboard preview, and robots (like Facebook's link preview).{report.since && ` Counting since ${longDay.format(dayOf(report.since))}.`}
    </p>
  </>;
}

/** One bar per day, one color (it is one series). Hover or tap a day for its number. */
function DailyChart({ daily }: { daily: Report["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at the box's real width, so labels stay readable on a phone instead of shrinking with the picture.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setW(Math.max(280, Math.round(el.clientWidth)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const H = W < 480 ? 200 : 240, top = 16, bottom = 28, left = 36, gap = 2;
  const every = W < 480 ? 10 : 7; // date labels under every n-th day
  const max = Math.max(1, ...daily.map((d) => d.visitors));
  const step = niceStep(max);
  const ceiling = Math.ceil(max / step) * step;
  const plotH = H - top - bottom;
  const slot = (W - left) / daily.length;
  const y = (v: number) => top + plotH - (v / ceiling) * plotH;
  const ticks = Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step);
  const bar = (i: number, v: number) => {
    const x = left + i * slot + gap / 2, w = slot - gap, h = Math.max(0, (v / ceiling) * plotH), base = top + plotH;
    if (h === 0) return "";
    const r = Math.min(4, w / 2, h);
    return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
  };
  const shown = hover !== null ? daily[hover] : null;

  return (
    <div className="d-chart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Visitors per day for the last ${daily.length} days, from ${shortDay.format(dayOf(daily[0].day))} to today. Highest: ${max}.`}>
        {ticks.map((t) => <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} className={t === 0 ? "d-axis" : "d-grid"} />
          <text x={left - 8} y={y(t) + 4} textAnchor="end" className="d-tick">{t}</text>
        </g>)}
        {daily.map((d, i) => <path key={d.day} d={bar(i, d.visitors)} className={`d-bar ${hover === i ? "on" : ""} ${i === daily.length - 1 ? "today" : ""}`} />)}
        {daily.map((d, i) => (i % every === (daily.length - 1) % every) && <text key={d.day} x={left + i * slot + slot / 2} y={H - 8} textAnchor="middle" className="d-tick">{i === daily.length - 1 ? "Today" : shortDay.format(dayOf(d.day))}</text>)}
        {/* Hit areas: the whole column, so thin bars are easy to hover or tap */}
        {daily.map((d, i) => <rect key={d.day} x={left + i * slot} y={top} width={slot} height={plotH} fill="transparent"
          onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
          tabIndex={0} aria-label={`${longDay.format(dayOf(d.day))}: ${people(d.visitors)}`} />)}
      </svg>
      {shown && hover !== null && (
        <div className="d-tip" role="status" style={{ left: `${((left + hover * slot + slot / 2) / W) * 100}%` }}>
          <strong>{people(shown.visitors)}</strong><span>{hover === daily.length - 1 ? "Today so far" : longDay.format(dayOf(shown.day))}</span>
        </div>
      )}
    </div>
  );
}

/** A round step for the axis: 1, 2, 5, 10, 20, 50… so the top line is a plain number. */
function niceStep(max: number) {
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? power * 10;
}

/** Names with a bar for their share of the biggest one; the number is always written out. */
function Ranked({ rows, names }: { rows: Named[]; names: Record<string, string> }) {
  if (!rows.length) return <p className="d-hint">No visits yet.</p>;
  const most = Math.max(...rows.map((r) => r.visitors));
  return (
    <ul className="d-ranked">
      {rows.map((r) => (
        <li key={r.name}>
          <span className="d-ranked-name">{names[r.name] ?? r.name}</span>
          <span className="d-ranked-bar" aria-hidden="true"><i style={{ width: `${(r.visitors / most) * 100}%` }} /></span>
          <strong>{r.visitors.toLocaleString("en-PH")}</strong>
        </li>
      ))}
    </ul>
  );
}
