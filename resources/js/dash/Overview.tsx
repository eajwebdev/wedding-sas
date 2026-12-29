import { useEffect, useState } from "react";
import { ArrowRight, CalendarHeart, Check, CircleCheck, Circle, Copy, ExternalLink, Plus, Share2 } from "lucide-react";
import { buildInvitation, type Content } from "@/lib/content";
import { eventOf, fullName, isSamplePhoto } from "@/lib/events";
import { peso, saleEnds } from "@/lib/trial";
import { api, type GuestData } from "./api";
import { HiddenReplies } from "./Guests";
import type { WeddingData } from "./Dashboard";

/** Whole calendar days from today until the event, both counted on the event's own clock. */
export function daysUntil(startsAt: number, timeZone: string) {
  const day = (t: number) => {
    const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(t).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  try {
    return Math.round((day(startsAt) - day(Date.now())) / 86400000);
  } catch {
    return Math.ceil((startsAt - Date.now()) / 86400000);
  }
}
export const dayCount = (days: number) => (days > 1 ? `${days} days to go` : days === 1 ? "Tomorrow" : days === 0 ? "Today" : "Already passed");

type Step = { done: boolean; title: string; about: string; tab: string; action: string; optional?: boolean };

/** The host's home: where things stand, and the next thing to do. */
export default function Overview({ info, content: c, go, onChange, onAdd }: {
  info: WeddingData; content: Content; go: (tab: string) => void; onChange: (next: Partial<WeddingData>) => void; onAdd?: () => void;
}) {
  const [guests, setGuests] = useState<GuestData | null>(null);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { api<GuestData>("my/guests").then((r) => r.ok && setGuests(r.data)); }, []);

  const invitation = buildInvitation({ content: c, slug: info.slug, sample: false }, true);
  const url = `${window.location.origin}/${info.slug}`;
  const ownPhotos = c.photos.length > 0 && !c.photos.some((p) => isSamplePhoto(p.src));

  const steps: Step[] = [
    { done: !!c.date.local, title: `Set your ${eventOf(c.event).noun} date`, about: "Turns on the countdown and the calendar button.", tab: "basics", action: "Add date" },
    { done: !!c.venue.address.trim(), title: "Add the venue address", about: "Guests get a map and a directions button.", tab: "basics", action: "Add address" },
    { done: ownPhotos, title: "Upload your own photos", about: "They replace the sample photos everywhere.", tab: "photos", action: "Add photos" },
    { done: (guests?.invites.length ?? 0) > 0, title: "Make personal links for guests", about: "Each one greets the guest by name and limits their seats.", tab: "guests", action: "Make links", optional: true },
    ...(info.trial && info.receipt?.status === "review" ? [{ done: false, title: "Receipt sent: waiting for approval", tab: "payment", action: "View", about: "We are checking your payment. Your invitation opens once it is approved." }]
      : info.trial ? [{ done: false, title: `Pay ${peso(info.trial.price)} to open everything`, tab: "payment", action: "Pay",
      about: info.trial.sale ? `${info.trial.sale.name}: usually ${peso(info.trial.regular)}, until ${saleEnds(info.trial.sale.endsAt)} only.` : "Removes the \"not paid\" messages guests see." }] : []),
  ];
  const needed = steps.filter((s) => !s.optional);
  const doneCount = needed.filter((s) => s.done).length;

  async function publish() {
    const res = await api<{ slug: string; published: boolean }>("my/settings", "PUT", { published: true });
    if (res.ok) onChange(res.data);
    setNote(res.ok ? "Your invitation is online." : res.message);
  }
  function copy() {
    (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); })
      .catch(() => window.prompt("Your invitation link", url));
  }
  async function share() {
    try {
      await navigator.share({ title: fullName(c.names), text: c.text.shareDescription || "You're invited to celebrate with us", url });
    } catch { /* closed by the user */ }
  }

  const status = info.suspended ? ["bad", "Switched off. Please contact us."]
    : !info.published ? ["warn", "Hidden: only you can open it"]
    : info.trial ? ["warn", "Online, with \"not paid\" messages"] : ["good", "Online for your guests"];
  const coming = guests?.rsvps.filter((r) => r.attendance === "yes") ?? [];

  return (
    <div className="d-overview">
      <section className="d-card d-hello">
        <p className="d-hint">Welcome back</p>
        <h2>{fullName(c.names)}</h2>
        <p className="d-when">
          <CalendarHeart size={18} />
          {invitation.startsAt === null ? <>No date yet. <button type="button" className="d-link" onClick={() => go("basics")}>Set it</button></>
            : <><strong>{invitation.dateText}</strong><span>{dayCount(daysUntil(invitation.startsAt, c.date.timezone))}</span></>}
        </p>
      </section>

      <section className="d-card">
        <div className="d-card-head"><h3>Your invitation link</h3><span className={`d-pill ${status[0]}`}>{status[1]}</span></div>
        <p className="d-address">{url}</p>
        <div className="d-actions">
          <button type="button" className="d-button primary" onClick={copy}>{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy link</>}</button>
          {"share" in navigator && <button type="button" className="d-button" onClick={share}><Share2 size={16} /> Share</button>}
          <a className="d-button" href={`/${info.slug}`} target="_blank" rel="noopener"><ExternalLink size={16} /> Open</a>
          {!info.published && !info.suspended && <button type="button" className="d-button" onClick={publish}>Put it online</button>}
        </div>
        {note && <p className="d-notice" role="status">{note}</p>}
      </section>

      <section className="d-card">
        <div className="d-card-head"><h3>Replies</h3><button type="button" className="d-button" onClick={() => go("guests")}>See guests <ArrowRight size={15} /></button></div>
        {guests === null ? <p className="d-hint">Loading…</p> : guests.hiddenReplies !== null ? <HiddenReplies count={guests.hiddenReplies} onPay={info.trial ? () => go("payment") : undefined} /> : (
          <dl className="d-stats flat">
            <div><dt>Attending</dt><dd>{coming.reduce((n, r) => n + r.guestCount, 0)}</dd></div>
            <div><dt>Replies</dt><dd>{guests.rsvps.length}</dd></div>
            <div><dt>Declined</dt><dd>{guests.rsvps.length - coming.length}</dd></div>
            <div><dt>Waiting</dt><dd>{guests.invites.filter((i) => !i.reply).length}</dd></div>
          </dl>
        )}
      </section>

      <section className="d-card">
        <div className="d-card-head">
          <h3>Get ready to send</h3>
          <span className="d-hint">{doneCount} of {needed.length} done</span>
        </div>
        <div className="d-progress" aria-hidden="true"><i style={{ width: `${(doneCount / needed.length) * 100}%` }} /></div>
        <ul className="d-steps">
          {steps.map((s) => (
            <li key={s.title} className={s.done ? "done" : ""}>
              {s.done ? <CircleCheck size={22} className="ok" /> : <Circle size={22} />}
              <div><strong>{s.title}{s.optional && <small className="d-tag">Recommended</small>}</strong><small>{s.about}</small></div>
              {!s.done && <button type="button" className="d-button" onClick={() => go(s.tab)}>{s.action}</button>}
            </li>
          ))}
        </ul>
        <p className="d-hint">Everything you change is saved by itself. While you edit, the preview shows your invitation as guests will see it.</p>
      </section>

      {onAdd && <section className="d-card">
        <div className="d-card-head"><h3>Planning another celebration?</h3><button type="button" className="d-button" onClick={onAdd}><Plus size={16} /> Add an event</button></div>
        <p className="d-hint">Keep a wedding, a debut, a christening and more in this one account. Each has its own link, guests and payment.</p>
      </section>}
    </div>
  );
}
