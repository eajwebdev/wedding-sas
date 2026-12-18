import { useEffect, useState, type FormEvent } from "react";
import { Check, Download, QrCode } from "lucide-react";
import { deleteDate, peso, saleEnds, saleNote, timeLeft, type Trial } from "@/lib/trial";
import Price from "@/components/Price";
import { api, type Receipt } from "./api";
import MayaPayment from "./MayaPayment";

/** On every dashboard tab until the invitation is paid. */
export function TrialBanner({ trial, receipt, onPay }: { trial: Trial; receipt: Receipt | null; onPay?: () => void }) {
  if (receipt?.status === "review") return (
    <div className="d-trial waiting" role="note">
      <p><strong>Receipt sent. Waiting for approval.</strong> Until then guests still see "not paid" messages.</p>
      {onPay && <button type="button" className="d-button" onClick={onPay}>See payment</button>}
    </div>
  );
  return (
    <div className="d-trial" role="note">
      {trial.endsAt
        ? <p><strong>Trial: {timeLeft(trial.endsAt)}.</strong> Your invitation, photos and guest list will be deleted on {deleteDate(trial.endsAt)} if not paid. Until then guests see "not paid" messages.</p>
        : <p><strong>Not paid yet.</strong> Guests see "not paid" messages on your invitation.</p>}
      {trial.sale && <p className="d-trial-sale"><strong>{trial.sale.name}:</strong> pay {peso(trial.price)} instead of {peso(trial.regular)} until {saleEnds(trial.sale.endsAt)}.</p>}
      {onPay && <button type="button" className="d-button" onClick={onPay}>Pay <Price offer={trial} /></button>}
    </div>
  );
}

type Qr = { image: string; amount: number; expiresAt: string; test: boolean; testUrl: string | null };

export default function Payment({ trial, paid, receipt, onReceipt, onPaid }: {
  trial: Trial | null; paid: boolean; receipt: Receipt | null; onReceipt: (r: Receipt | null) => void; onPaid: () => void;
}) {
  const [maya, setMaya] = useState<boolean | null>(null); // whether there is a Maya QR; null while loading
  const waiting = receipt?.status === "review";
  const [qr, setQr] = useState<Qr | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [left, setLeft] = useState(0);

  async function start() {
    setPending(true);
    const res = await api<Qr>("my/payment", "POST");
    setPending(false);
    setError(res.message);
    if (res.ok) setQr(res.data);
  }

  // While the QR code is open: count down, and ask the server whether it has been paid.
  useEffect(() => {
    if (!qr) return;
    const ends = Date.parse(qr.expiresAt);
    let stopped = false;
    const tick = window.setInterval(() => setLeft(Math.max(0, Math.round((ends - Date.now()) / 1000))), 1000);
    setLeft(Math.max(0, Math.round((ends - Date.now()) / 1000)));
    let timer = 0;
    const check = async () => {
      const res = await api<{ paid: boolean }>("my/payment");
      if (stopped) return;
      if (res.ok && res.data.paid) { onPaid(); return; }
      if (Date.now() < ends + 120000) timer = window.setTimeout(check, 5000);
    };
    timer = window.setTimeout(check, 5000);
    return () => { stopped = true; window.clearInterval(tick); window.clearTimeout(timer); };
  }, [qr]);

  if (paid) return <section className="d-card"><h3><Check size={18} /> Paid</h3><p>Your whole invitation is open to guests, and it will not be deleted.</p></section>;
  if (!trial) return <section className="d-card"><p>There is nothing to pay.</p></section>;

  return (
    <section className="d-card d-pay">
      {trial.sale && <p className="d-sale-badge">{trial.sale.name} · until {saleEnds(trial.sale.endsAt)}</p>}
      <p className="d-price">{trial.sale && <s>{peso(trial.regular)}</s>}{peso(trial.price)} <small>one-time payment</small></p>
      {trial.sale && <p className="d-notice">{saleNote(trial)} You save {peso(trial.regular - trial.price)}. Pay before the sale ends to keep this price.</p>}
      <p>Removes the "not paid" messages your guests see, shows you every reply{trial.endsAt && ", and stops the deletion"}.</p>
      <MayaPayment trial={trial} receipt={receipt} onReceipt={onReceipt} onPaid={onPaid} onReady={setMaya} />
      {trial.endsAt && maya && !waiting && !qr && <h3>Or pay without a receipt</h3>}
      {maya === false && !trial.endsAt && <p className="d-warning">Online payment is not ready yet. Please contact us to pay, and we will open your invitation.</p>}
      {trial.endsAt && !waiting && !qr && <button type="button" className="d-button primary" onClick={start} disabled={pending}><QrCode size={17} /> {pending ? "Creating your QR code…" : "Show my QR code"}</button>}
      {error && <p className="d-error" role="alert">{error}</p>}
      {qr && (left > 0 ? <>
        {qr.test && <p className="d-warning">Test mode. Do not scan this with a real bank or e-wallet app: real money would be sent.{qr.testUrl && <> <a href={qr.testUrl} target="_blank" rel="noopener noreferrer">Simulate the payment</a></>}</p>}
        <img className="d-qr" src={qr.image} alt={`QR Ph code for ${peso(qr.amount)}`} />
        <p role="status">Waiting for your payment. This code works for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}.</p>
        <ol>
          <li>Open GCash, Maya or your bank app and choose Scan QR.</li>
          <li>Scan this code. On the same phone, save the picture and upload it in the app.</li>
          <li>Pay, then come back here. This page updates by itself.</li>
        </ol>
        <a className="d-button" href={qr.image} download="invitation-qr.png"><Download size={16} /> Save QR picture</a>
      </> : <>
        <p className="d-warning">This QR code has expired. If you already paid, wait a moment and reload this page.</p>
        <button type="button" className="d-button primary" onClick={start} disabled={pending}>Make a new QR code</button>
      </>)}
    </section>
  );
}

type Pricing = { price: number; days: number; mode: "" | "live" | "test"; enabled: boolean; webhook: string; collected: number; paidCount: number;
  salePrice: number; saleName: string; saleEnds: string; saleOn: boolean };
/** Site owner: the price and how long a trial lasts. */
export function PricingSettings() {
  const [data, setData] = useState<Pricing | null>(null);
  const [note, setNote] = useState({ ok: true, text: "" });
  useEffect(() => { api<Pricing>("owner/pricing").then((r) => (r.ok ? setData(r.data) : setNote({ ok: false, text: r.message }))); }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const res = await api<Pricing>("owner/pricing", "PUT", {
      price: Number(form.get("price")), days: Number(form.get("days")),
      salePrice: Number(form.get("salePrice") || 0), saleName: String(form.get("saleName") ?? ""), saleEnds: String(form.get("saleEnds") ?? "") || null,
    });
    if (res.ok) setData(res.data);
    setNote({ ok: res.ok, text: res.ok ? "Saved." : res.message });
  }
  if (!data) return <p className={note.ok ? "d-hint" : "d-error"}>{note.text || "Loading…"}</p>;
  return <div className="d-admin-grid">
    <section className="d-card">
      <h3>Price and trial</h3>
      <form onSubmit={save}>
        <div className="d-field"><label htmlFor="o-price">Regular price (pesos)</label><input id="o-price" name="price" type="number" inputMode="numeric" min={0} max={100000} defaultValue={data.price} required /><p className="d-hint">Couples and guests see this price in the "not paid" messages on every unpaid invitation. 0 makes invitations free.</p></div>
        <div className="d-field"><label htmlFor="o-days">Delete unpaid invitations after (days)</label><input id="o-days" name="days" type="number" inputMode="numeric" min={1} max={60} defaultValue={data.days} required /><p className="d-hint">Applies to new sign-ups. Couples already on trial keep the date they were shown.</p></div>
        <h3>Sale</h3>
        {data.saleOn ? <p className="d-notice">On now: couples pay {peso(data.salePrice)} instead of {peso(data.price)}. They see it on the home page, the sign-up page and their dashboard.</p>
          : <p className="d-hint">Off. Set a sale price and a last day to show a crossed-out regular price everywhere couples see the price.</p>}
        <div className="d-pair">
          <div className="d-field"><label htmlFor="o-sale-price">Sale price (pesos)</label><input id="o-sale-price" name="salePrice" type="number" inputMode="numeric" min={0} max={100000} defaultValue={data.salePrice || ""} placeholder="No sale" /></div>
          <div className="d-field"><label htmlFor="o-sale-ends">Last day of the sale</label><input id="o-sale-ends" name="saleEnds" type="date" defaultValue={data.saleEnds} /></div>
        </div>
        <div className="d-field"><label htmlFor="o-sale-name">Sale name</label><input id="o-sale-name" name="saleName" maxLength={40} defaultValue={data.saleName} placeholder="December Sale" /><p className="d-hint">Ends by itself at midnight (Philippine time) after the last day. Empty the sale price to stop it sooner.</p></div>
        <button className="d-button primary">Save</button>
      </form>
      {note.text && <p className={note.ok ? "d-notice" : "d-error"} role="status">{note.text}</p>}
    </section>
    <section className="d-card">
      <h3>PayMongo</h3>
      {data.mode === "" ? <p className="d-hint">Not connected. Couples pay to your Maya QR and you approve their receipts under All couples. PayMongo is optional: with PAYMONGO_SECRET_KEY in the .env file, payments are confirmed by themselves.</p>
        : data.mode === "test" ? <p className="d-warning">Connected in test mode. Use your live key before you accept real couples.</p>
        : <p className="d-notice">Connected and ready for real payments.</p>}
      <p>"Not paid" messages are {data.price > 0 ? "on" : "off"}. Automatic deletion is {data.enabled ? "on" : "off"}.</p>
      <p>{peso(data.collected)} collected from {data.paidCount} {data.paidCount === 1 ? "payment" : "payments"}.</p>
      <p className="d-hint">Webhook address for the payment.paid event:<br /><code>{data.webhook}</code></p>
    </section>
  </div>;
}
