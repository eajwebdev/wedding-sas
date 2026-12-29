import { useEffect, useRef, useState, type FormEvent } from "react";
import { BadgeCheck, Clock, Download, ImageUp, Send, X } from "lucide-react";
import { peso, type Trial } from "@/lib/trial";
import { api, shrink, type Receipt } from "./api";
import { confirmAction } from "./confirm";

const when = (iso: string) => new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** Couples: pay to the owner's Maya QR, attach the receipt, then wait for the owner to approve it. */
export default function MayaPayment({ trial, receipt, onReceipt, onPaid, onReady }: {
  trial: Trial; receipt: Receipt | null; onReceipt: (r: Receipt | null) => void; onPaid: () => void; onReady: (hasQr: boolean) => void;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [picture, setPicture] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const waiting = receipt?.status === "review";

  // Load once, then keep asking while a receipt waits, so approval shows up without reloading.
  useEffect(() => {
    let timer = 0, stopped = false;
    const check = async () => {
      const res = await api<{ qr: string | null; paid: boolean; receipt: Receipt | null }>("my/payment/maya");
      if (stopped) return;
      if (res.ok) {
        if (res.data.paid) { onPaid(); return; }
        setQr(res.data.qr);
        onReady(res.data.qr !== null);
        onReceipt(res.data.receipt);
      }
      if (waiting) timer = window.setTimeout(check, 15000);
    };
    check();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [waiting]);

  useEffect(() => {
    if (!file) { setPicture(""); return; }
    const url = URL.createObjectURL(file);
    setPicture(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) { setError("Attach a picture of your receipt first."); return; }
    const form = new FormData();
    form.append("reference", String(new FormData(e.currentTarget).get("reference") ?? ""));
    setSending(true);
    setError("");
    try {
      form.append("file", await shrink(file, 2048), "receipt.jpg");
    } catch {
      setSending(false);
      setError("This browser can't read that picture. Attach a screenshot, or save it as JPG or PNG first.");
      return;
    }
    const res = await api<{ receipt: Receipt }>("my/payment/receipt", "POST", form);
    setSending(false);
    setError(res.message);
    if (res.ok) { setFile(null); onReceipt(res.data.receipt); }
  }

  if (waiting) return (
    <div className="d-waiting" role="status">
      <Clock size={26} />
      <div>
        <strong>Waiting for approval</strong>
        <p>We got your receipt for {peso(receipt.amount)} on {when(receipt.sentAt)}{receipt.reference && <> (reference {receipt.reference})</>}. We will check it and open your invitation. You don't need to pay again.</p>
      </div>
    </div>
  );
  if (!qr) return null;
  return <>
    {receipt?.status === "declined" && <p className="d-error" role="alert"><strong>Your last receipt was not approved.</strong> {receipt.note || "We could not find the payment."} Please check it and send it again.</p>}
    <h3>1. Pay {peso(trial.price)} with this QR code</h3>
    <div className="d-maya">
      <img className="d-qr" src={qr} alt="Maya QR code to pay to" width={1080} height={1397} />
      <div>
        <ol>
          <li>Open Maya, GCash or your bank app and choose Scan QR.</li>
          <li>Scan this code. On the same phone, save the picture and upload it in the app.</li>
          <li>Send exactly <strong>{peso(trial.price)}</strong>.</li>
          <li>Take a screenshot of the receipt.</li>
        </ol>
        <a className="d-button" href={qr} download="maya-qr.jpg"><Download size={16} /> Save QR picture</a>
      </div>
    </div>
    <h3>2. Already paid? Attach your receipt</h3>
    <form onSubmit={send}>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Receipt picture" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(""); e.target.value = ""; }} />
      {picture && <img className="d-receipt" src={picture} alt="Your receipt" />}
      <button type="button" className="d-button" onClick={() => input.current?.click()}><ImageUp size={16} /> {file ? "Choose another picture" : "Attach receipt"}</button>
      <div className="d-field"><label htmlFor="pay-reference">Reference number (optional)</label><input id="pay-reference" name="reference" maxLength={60} autoComplete="off" /><p className="d-hint">It is on your receipt, and helps us find your payment faster.</p></div>
      <button className="d-button primary" disabled={sending || !file}><Send size={16} /> {sending ? "Sending…" : "Send for approval"}</button>
    </form>
    {error && <p className="d-error" role="alert">{error}</p>}
  </>;
}

export type ToReview = { id: number; amount: number; reference: string; sentAt: string };

/** Site owner: one receipt to check against the money that arrived in Maya. */
export function ReceiptReview({ receipt, names, slug, phone, onDone }: { receipt: ToReview; names: string; slug: string; phone: string; onDone: () => void }) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const src = `/api/owner/payments/${receipt.id}/receipt`;
  async function decide(approve: boolean) {
    if (approve && !(await confirmAction({ title: `Approve ${peso(receipt.amount)} from ${names}?`, body: "Check that the money is in your Maya account first. Their invitation opens right away.", ok: "Approve payment" }))) return;
    setBusy(true);
    const res = await api(`owner/payments/${receipt.id}/review`, "POST", { approve, note });
    setBusy(false);
    setError(res.message);
    if (res.ok) onDone();
  }
  return (
    <li className="d-review">
      <a href={src} target="_blank" rel="noopener" title="Open the full picture"><img src={src} alt={`Receipt from ${names}`} /></a>
      <div>
        <strong>{names}</strong>
        <small>/{slug}{phone && ` · ${phone}`}</small>
        <p>Should be <strong>{peso(receipt.amount)}</strong>{receipt.reference && <> · Reference <strong>{receipt.reference}</strong></>}</p>
        <small>Sent {when(receipt.sentAt)}</small>
        {declining ? <>
          <div className="d-field"><label htmlFor={`why-${receipt.id}`}>Why? The customer will read this.</label><input id={`why-${receipt.id}`} value={note} maxLength={200} placeholder="The payment has not arrived in our Maya account." onChange={(e) => setNote(e.target.value)} autoFocus /></div>
          <div className="d-actions">
            <button type="button" className="d-button" disabled={busy} onClick={() => decide(false)}>Decline receipt</button>
            <button type="button" className="d-button" onClick={() => setDeclining(false)}>Cancel</button>
          </div>
        </> : (
          <div className="d-actions">
            <button type="button" className="d-button primary" disabled={busy} onClick={() => decide(true)}><BadgeCheck size={16} /> Approve</button>
            <button type="button" className="d-button" disabled={busy} onClick={() => setDeclining(true)}><X size={16} /> Decline</button>
          </div>
        )}
        {error && <p className="d-error" role="alert">{error}</p>}
      </div>
    </li>
  );
}
