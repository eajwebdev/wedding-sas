import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Download, Link2, Plus, Trash2 } from "lucide-react";
import { api, type GuestData } from "./api";

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" });

export default function Guests({ slug }: { slug: string }) {
  const [data, setData] = useState<GuestData | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(0);

  const load = useCallback(async () => {
    const res = await api<GuestData>("my/guests");
    if (res.ok) setData(res.data); else setError(res.message);
  }, []);
  useEffect(() => { load(); }, [load]);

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
  function copy(id: number, code: string, name: string) {
    const url = `${window.location.origin}/${slug}?invite=${code}`;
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

  return (
    <div className="d-guests">
      <dl className="d-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {error && <p className="d-error" role="alert">{error}</p>}

      <section className="d-card">
        <h3>Personal links</h3>
        <p className="d-hint">Make one link per guest or family. It greets them by name, limits their seats, and lets them change their reply later.</p>
        <form className="d-invite-form" onSubmit={create}>
          <div className="d-field"><label htmlFor="g-name">Guest or family name</label><input id="g-name" name="name" required minLength={2} maxLength={100} placeholder="Santos Family" autoComplete="off" /></div>
          <div className="d-field"><label htmlFor="g-seats">Seats</label><input id="g-seats" name="seats" type="number" inputMode="numeric" min={1} max={data.maxInviteSeats} defaultValue={2} required /></div>
          <button className="d-button primary" disabled={pending}><Plus size={16} /> {pending ? "Creating…" : "Create link"}</button>
        </form>
        {data.invites.length > 0 && (
          <ul className="d-rows">
            {data.invites.map((i) => (
              <li key={i.id}>
                <div><strong>{i.name}</strong><small>{i.seats} {i.seats === 1 ? "seat" : "seats"} · {i.reply ? (i.reply.attendance === "yes" ? `Attending, ${i.reply.guestCount}` : "Declined") : "Waiting for a reply"}</small></div>
                <button type="button" className="d-button" onClick={() => copy(i.id, i.code, i.name)}>{copied === i.id ? <><Check size={15} /> Copied</> : <><Link2 size={15} /> Copy link</>}</button>
                <button type="button" className="d-icon-button danger" aria-label={`Delete link for ${i.name}`}
                  onClick={() => window.confirm(`Delete the link for ${i.name}? It stops working. A reply they already sent is kept.`) && change(`my/invites/${i.id}`, "DELETE")}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="d-card">
        <div className="d-card-head"><h3>Replies</h3>{(data.rsvps.length > 0 || data.invites.length > 0) && <a className="d-button" href="/api/my/export" download><Download size={15} /> Download list</a>}</div>
        {data.rsvps.length === 0 ? <p className="d-hint">No replies yet. They will appear here as your guests respond.</p> : (
          <ul className="d-rows">
            {data.rsvps.map((r) => (
              <li key={r.id}>
                <div>
                  <strong>{r.guestName}</strong>
                  <small>{r.attendance === "yes" ? `Attending, ${r.guestCount}` : "Declined"} · {when.format(new Date(r.createdAt))}{r.phone && <> · <a href={`tel:${r.phone.replace(/[^0-9+]/g, "")}`}>{r.phone}</a></>}</small>
                  {r.message && <p>{r.message}</p>}
                </div>
                <button type="button" className="d-icon-button danger" aria-label={`Delete reply from ${r.guestName}`}
                  onClick={() => window.confirm(`Delete the reply from ${r.guestName}? This cannot be undone.`) && change(`my/rsvps/${r.id}`, "DELETE")}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
