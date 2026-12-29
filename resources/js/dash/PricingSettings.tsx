import { useEffect, useState, type FormEvent } from "react";
import { EVENTS } from "@/lib/events";
import { peso, saleEnds } from "@/lib/trial";
import { api } from "./api";

type Price = { price: number; salePrice: number; saleName: string; saleEnds: string };
type Pricing = { prices: (Price & { id: string })[]; days: number; mode: "" | "live" | "test"; collected: number; paidCount: number };
/** What is typed: kept as text, so a box can be emptied while typing. */
type Row = { id: string; price: string; salePrice: string; saleName: string; saleEnds: string };
type Part = Omit<Row, "id">;

const toRow = (p: Price & { id: string }): Row => ({ id: p.id, price: String(p.price), salePrice: p.salePrice ? String(p.salePrice) : "", saleName: p.saleName, saleEnds: p.saleEnds });
const BLANK: Part = { price: "", salePrice: "", saleName: "", saleEnds: "" };

/** What customers of this event pay with the numbers as they are typed now. */
function promoState(r: Row): { text: string; kind: "good" | "bad" | "plain" } {
  const price = Number(r.price), promo = Number(r.salePrice);
  if (!price) return { text: "Free", kind: "plain" };
  if (!promo) return { text: `${peso(price)}, no promo`, kind: "plain" };
  if (promo >= price) return { text: "Promo must be lower than the regular price", kind: "bad" };
  if (!r.saleEnds) return { text: "Pick the promo's last day", kind: "bad" };
  const ends = `${r.saleEnds}T23:59:59+08:00`; // promos end at midnight, Philippine time
  if (Date.parse(ends) < Date.now()) return { text: `Promo ended. Now ${peso(price)}`, kind: "plain" };
  return { text: `Promo: ${peso(promo)} until ${saleEnds(ends)}`, kind: "good" };
}

function Boxes({ of, value, onChange }: { of: string; value: Part; onChange: (next: Partial<Part>) => void }) {
  const id = (name: string) => `price-${of}-${name}`;
  return (
    <div className="d-price-boxes">
      <div className="d-field"><label htmlFor={id("price")}>Regular price</label><input id={id("price")} type="number" inputMode="numeric" min={0} max={100000} required={of !== "all"} value={value.price} onChange={(e) => onChange({ price: e.target.value })} /></div>
      <div className="d-field"><label htmlFor={id("promo")}>Promo price</label><input id={id("promo")} type="number" inputMode="numeric" min={0} max={100000} value={value.salePrice} placeholder="No promo" onChange={(e) => onChange({ salePrice: e.target.value })} /></div>
      <div className="d-field"><label htmlFor={id("ends")}>Promo's last day</label><input id={id("ends")} type="date" value={value.saleEnds} onChange={(e) => onChange({ saleEnds: e.target.value })} /></div>
      <div className="d-field"><label htmlFor={id("name")}>Promo name</label><input id={id("name")} maxLength={40} value={value.saleName} placeholder="New Year Promo" onChange={(e) => onChange({ saleName: e.target.value })} /></div>
    </div>
  );
}

/** Site owner: the price and promo of every kind of event, and how long a trial lasts. */
export default function PricingSettings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [days, setDays] = useState("");
  const [all, setAll] = useState<Part>(BLANK);
  const [note, setNote] = useState({ ok: true, text: "" });
  const [saving, setSaving] = useState(false);
  const show = (d: Pricing) => { setRows(d.prices.map(toRow)); setDays(String(d.days)); };
  useEffect(() => { api<Pricing>("owner/pricing").then((r) => (r.ok ? show(r.data) : setNote({ ok: false, text: r.message }))); }, []);
  if (!rows) return <p className={note.ok ? "d-hint" : "d-error"}>{note.text || "Loading…"}</p>;

  const change = (id: string, next: Partial<Part>) => { setNote({ ok: true, text: "" }); setRows(rows.map((r) => (r.id === id ? { ...r, ...next } : r))); };
  function fillAll() {
    const typed = Object.fromEntries(Object.entries(all).filter(([, v]) => v.trim())) as Partial<Part>;
    setRows(rows!.map((r) => ({ ...r, ...typed })));
    setNote({ ok: true, text: "Filled in for every event. Press Save prices to use them." });
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await api<Pricing>("owner/pricing", "PUT", { days: Number(days), prices: rows!.map((r) => ({ ...r, price: Number(r.price), salePrice: Number(r.salePrice || 0), saleEnds: r.saleEnds || null })) });
    setSaving(false);
    if (res.ok) show(res.data);
    setNote({ ok: res.ok, text: res.ok ? "Saved. Customers see these prices now." : res.message });
  }

  return <>
    <section className="d-card">
      <h3>Same price for every event</h3>
      <p className="d-hint">Fill in what should be the same, then change any event below. Boxes left empty are not touched.</p>
      <Boxes of="all" value={all} onChange={(next) => setAll({ ...all, ...next })} />
      <div className="d-actions">
        <button type="button" className="d-button" onClick={fillAll} disabled={!Object.values(all).some((v) => v.trim())}>Fill in all events</button>
        <button type="button" className="d-button" onClick={() => { setRows(rows.map((r) => ({ ...r, salePrice: "", saleName: "", saleEnds: "" }))); setNote({ ok: true, text: "All promos cleared. Press Save prices to end them." }); }} disabled={!rows.some((r) => r.salePrice)}>Clear all promos</button>
      </div>
    </section>
    <form className="d-card" onSubmit={save}>
      <h3>Price of each event</h3>
      <p className="d-hint">In pesos, paid once. A price of 0 makes that event free. While a promo runs, customers see the regular price crossed out. It ends by itself at midnight (Philippine time) after its last day.</p>
      <ul className="d-prices">
        {rows.map((r) => {
          const state = promoState(r);
          return (
            <li key={r.id}>
              <div className="d-price-head"><img src={EVENTS[r.id].image} alt="" /><strong>{EVENTS[r.id].label}</strong><span className={`d-pill ${state.kind}`}>{state.text}</span></div>
              <Boxes of={r.id} value={r} onChange={(next) => change(r.id, next)} />
            </li>
          );
        })}
      </ul>
      <div className="d-field d-price-days"><label htmlFor="o-days">Delete unpaid invitations after (days)</label><input id="o-days" type="number" inputMode="numeric" min={1} max={60} required value={days} onChange={(e) => setDays(e.target.value)} /><p className="d-hint">For new sign-ups of every event. Customers already on trial keep the date they were shown.</p></div>
      <p className="d-hint">New prices also apply to customers who have not paid yet. Receipts already sent keep their price.</p>
      {note.text && <p className={note.ok ? "d-notice" : "d-error"} role="status">{note.text}</p>}
      <button className="d-button primary" disabled={saving}>{saving ? "Saving…" : "Save prices"}</button>
    </form>
  </>;
}
