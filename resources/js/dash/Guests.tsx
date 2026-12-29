import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Download, Link2, Lock, Plus, Search, Share2, Trash2 } from "lucide-react";
import { api, eventQuery, type GuestData } from "./api";
import { confirmAction } from "./confirm";

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" });

type Show = "all" | "yes" | "no" | "waiting";
const SHOW: [Show, string][] = [["all", "Everyone"], ["yes", "Attending"], ["no", "Declined"], ["waiting", "No reply yet"]];
/** Lower case, without accents, so "nono" finds "Ñoño". */
const fold = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Waiting replies, while the invitation is unpaid: the couple sees how many, and pays to see who. */
export function HiddenReplies({ count, onPay }: { count: number; onPay?: () => void }) {
  return (
    <div className="d-hidden-replies" role="note">
      <Lock size={20} aria-hidden="true" />
      <p><strong>{count === 0 ? "Replies are hidden until you pay" : `${count} ${count === 1 ? "reply is" : "replies are"} waiting for you`}</strong>
        <span>Guests can already reply. Pay once to see who is coming, their messages, and to download your guest list.</span></p>
      {onPay && <button type="button" className="d-button primary" onClick={onPay}>Pay to see replies</button>}
    </div>
  );
}

export default function Guests({ slug, question, onPay }: { slug: string; question: string; onPay?: () => void }) {
  const [data, setData] = useState<GuestData | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(0);
  const [query, setQuery] = useState("");
  const [showing, setShowing] = useState<Show>("all");

  const load = useCallback(async () => {
    const res = await api<GuestData>("my/guests");
    if (res.ok) setData(res.data); else setError(res.message);
  }, []);
  // New replies show up by themselves: every 30 seconds while this is open, and on coming back to the page.
  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);

  async function change(path: string, method: string, body?: unknown) {
    const res = await api(path, method, body);
    setError(res.message);
    if (res.ok) await load();
    return res.ok;
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = new FormData(form);
    setPending(true);
    if (await change("my/invites", "POST", { name: values.get("name"), seats: Number(values.get("seats")) })) form.reset();
    setPending(false);
  }
  const linkFor = (code: string) => `${window.location.origin}/${slug}?invite=${code}`;
  async function share(code: string, name: string) {
    try { await navigator.share({ title: `Invitation for ${name}`, url: linkFor(code) }); } catch { /* closed by the user */ }
  }
  function copy(id: number, code: string, name: string) {
    const url = linkFor(code);
    (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => {
      setCopied(id);
      window.setTimeout(() => setCopied(0), 2000);
    }).catch(() => window.prompt(`Invitation link for ${name}`, url));
  }

  if (!data) return <p className={error ? "d-error" : "d-hint"} role="status">{error || "Loading your guests…"}</p>;
  const coming = data.rsvps.filter((r) => r.attendance === "yes");
  const stats: [string, number][] = [
    ["Guests attending", coming.reduce((sum, r) => sum + r.guestCount, 0)], ["Replies", data.rsvps.length],
    ["Declined", data.rsvps.length - coming.length], ["Awaiting reply", data.invites.filter((i) => !i.reply).length],
  ];
  // The host's own RSVP question: how many guests gave each answer.
  const answers = Object.entries(coming.reduce<Record<string, number>>((sum, r) => { if (r.answer) sum[r.answer] = (sum[r.answer] ?? 0) + r.guestCount; return sum; }, {})).sort((a, b) => b[1] - a[1]);
  const q = fold(query.trim());
  const found = (name: string) => !q || fold(name).includes(q);
  const invites = data.invites.filter((i) => found(i.name) && (showing === "all" || (showing === "waiting" ? !i.reply : i.reply?.attendance === showing)));
  const rsvps = showing === "waiting" ? [] : data.rsvps.filter((r) => found(r.guestName) && (showing === "all" || r.attendance === showing));
  const filtering = q !== "" || showing !== "all";
  const many = data.invites.length + data.rsvps.length > 6;

  return (
    <div className="d-guests">
      {data.hiddenReplies !== null ? <HiddenReplies count={data.hiddenReplies} onPay={onPay} />
        : <dl className="d-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {error && <p className="d-error" role="alert">{error}</p>}
      {many && (
        <div className="d-card d-filter">
          <div className="d-search"><Search size={17} aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a guest" aria-label="Find a guest by name" /></div>
          <div className="d-chips" role="group" aria-label="Show">
            {SHOW.map(([id, label]) => <button key={id} type="button" aria-pressed={showing === id} onClick={() => setShowing(id)}>{label}</button>)}
          </div>
        </div>
      )}

      {question && answers.length > 0 && data.hiddenReplies === null && (
        <section className="d-card">
          <h3>{question}</h3>
          <p className="d-hint">Answers from guests who are coming, counted by head.</p>
          <ul className="d-answers">{answers.slice(0, 12).map(([text, n]) => <li key={text}><span>{text}</span><strong>{n}</strong></li>)}</ul>
        </section>
      )}

      <section className="d-card">
        <h3>Personal links</h3>
        <p className="d-hint">Make one link per guest or family. It greets them by name, limits their seats, and lets them change their reply later.</p>
        <form className="d-invite-form" onSubmit={create}>
          <div className="d-field"><label htmlFor="g-name">Guest or family name</label><input id="g-name" name="name" required minLength={2} maxLength={100} placeholder="Santos Family" autoComplete="off" /></div>
          <div className="d-field"><label htmlFor="g-seats">Seats</label><input id="g-seats" name="seats" type="number" inputMode="numeric" min={1} max={data.maxInviteSeats} defaultValue={2} required /></div>
          <button className="d-button primary" disabled={pending}><Plus size={16} /> {pending ? "Creating…" : "Create link"}</button>
        </form>
        {filtering && data.invites.length > 0 && invites.length === 0 && <p className="d-hint">No personal links match.</p>}
        {invites.length > 0 && (
          <ul className="d-rows">
            {invites.map((i) => (
              <li key={i.id}>
                <div><strong>{i.name}</strong><small>{i.seats} {i.seats === 1 ? "seat" : "seats"}{data.hiddenReplies !== null ? "" : ` · ${i.reply ? (i.reply.attendance === "yes" ? `Attending, ${i.reply.guestCount}` : "Declined") : "Waiting for a reply"}`}</small></div>
                {"share" in navigator && <button type="button" className="d-icon-button" onClick={() => share(i.code, i.name)} aria-label={`Share the link for ${i.name}`} title="Share"><Share2 size={16} /></button>}
                <button type="button" className="d-button" onClick={() => copy(i.id, i.code, i.name)}>{copied === i.id ? <><Check size={15} /> Copied</> : <><Link2 size={15} /> Copy link</>}</button>
                <button type="button" className="d-icon-button danger" aria-label={`Delete link for ${i.name}`}
                  onClick={async () => await confirmAction({ title: `Delete the link for ${i.name}?`, body: "The link stops working. A reply they already sent is kept.", ok: "Delete link", danger: true }) && change(`my/invites/${i.id}`, "DELETE")}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="d-card">
        <div className="d-card-head"><h3>Replies</h3>{data.hiddenReplies === null && (data.rsvps.length > 0 || data.invites.length > 0) && <a className="d-button" href={`/api/my/export${eventQuery()}`} download><Download size={15} /> Download list</a>}</div>
        {data.hiddenReplies !== null ? <p className="d-hint">Replies appear here once your invitation is paid.</p>
          : data.rsvps.length === 0 ? <p className="d-hint">No replies yet. They will appear here as your guests respond.</p>
          : rsvps.length === 0 ? <p className="d-hint">{showing === "waiting" ? "Guests who have not replied are listed under Personal links." : "No replies match."}</p> : (
          <ul className="d-rows">
            {rsvps.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.guestName}</strong>
                  <small>{r.attendance === "yes" ? `Attending, ${r.guestCount}` : "Declined"} · {when.format(new Date(r.createdAt))}{r.phone && <> · <a href={`tel:${r.phone.replace(/[^0-9+]/g, "")}`}>{r.phone}</a></>}</small>
                  {r.answer && <p className="d-answer">{question || "Answer"} <strong>{r.answer}</strong></p>}
                  {r.message && <p>{r.message}</p>}
                </div>
                <button type="button" className="d-icon-button danger" aria-label={`Delete reply from ${r.guestName}`}
                  onClick={async () => await confirmAction({ title: `Delete the reply from ${r.guestName}?`, body: "This cannot be undone.", ok: "Delete reply", danger: true }) && change(`my/rsvps/${r.id}`, "DELETE")}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
