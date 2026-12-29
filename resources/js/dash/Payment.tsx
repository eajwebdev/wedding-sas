import { useEffect, useRef, useState } from "react";
import { Check, Download, Plus, QrCode } from "lucide-react";
import { deleteDate, peso, saleEnds, saleNote, timeLeft, type Trial } from "@/lib/trial";
import Price from "@/components/Price";
import { api, type Receipt } from "./api";
import MayaPayment from "./MayaPayment";

type BannerProps = { trial: Trial; receipt: Receipt | null; onPay?: () => void };
/** On every dashboard tab until the invitation is paid. Once it has scrolled away, one line of it stays at the top. */
export function TrialBanner(props: BannerProps) {
  const { trial, receipt, onPay } = props;
  const full = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver((entries) => setAway(!entries[entries.length - 1].isIntersecting), { rootMargin: "-126px 0px 0px" });
    io.observe(full.current!);
    return () => io.disconnect();
  }, []);
  const waiting = receipt?.status === "review";
  return <>
    <div ref={full}><FullBanner {...props} /></div>
    <div className="d-trial-mini">{away && onPay && (
      <div className={`d-trial ${waiting ? "waiting" : ""}`}>
        <strong>{waiting ? "Waiting for approval" : trial.endsAt ? `Trial: ${timeLeft(trial.endsAt)}` : "Not paid yet"}</strong>
        <button type="button" className="d-button" onClick={onPay}>{waiting ? "See payment" : <>Pay <Price offer={trial} /></>}</button>
      </div>
    )}</div>
  </>;
}

function FullBanner({ trial, receipt, onPay }: BannerProps) {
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

export default function Payment({ trial, paid, receipt, onReceipt, onPaid, onAdd }: {
  trial: Trial | null; paid: boolean; receipt: Receipt | null; onReceipt: (r: Receipt | null) => void; onPaid: () => void; onAdd?: () => void;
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

  if (paid) return <>
    <section className="d-card"><h3><Check size={18} /> Paid</h3><p>Your whole invitation is open to guests, and it will not be deleted.</p></section>
    {onAdd && <section className="d-card">
      <h3>Planning another celebration?</h3>
      <p>Keep a debut, a birthday, a christening and more in this one account. Each has its own link, design, guest list and payment, and is free to try first.</p>
      <button type="button" className="d-button primary" onClick={onAdd}><Plus size={17} /> Add another event</button>
    </section>}
  </>;
  if (!trial) return <section className="d-card"><p>There is nothing to pay.</p></section>;

  return (
    <section className="d-card d-pay">
      {trial.sale && <p className="d-sale-badge">{trial.sale.name} · until {saleEnds(trial.sale.endsAt)}</p>}
      <p className="d-price">{trial.sale && <s>{peso(trial.regular)}</s>}{peso(trial.price)} <small>one-time payment</small></p>
      {trial.sale && <p className="d-notice">{saleNote(trial)} You save {peso(trial.regular - trial.price)}. Pay before the promo ends to keep this price.</p>}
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
