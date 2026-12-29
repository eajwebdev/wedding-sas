"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Minus, Pencil, Plus, Send } from "lucide-react";
import { useInvitation } from "@/lib/content";

type Reply = { attendance: "yes" | "no"; guestCount: number; phone: string; message: string; answer: string };
/** A personal invite (/<slug>?invite=CODE): the name and seats come from the dashboard, and `reply` is the guest's last answer. */
export type InviteInfo = { code: string; name: string; seats: number; reply: Reply | null };
type RsvpResult = { state: "idle" | "loading" | "saved" | "error"; message: string };

export default function RsvpForm({ invite }: { invite: InviteInfo | null }) {
  const { content, slug, endsAt, preview, sample } = useInvitation();
  const t = content.text;
  const summary = (r: Reply) => (r.attendance === "yes" ? `${t.rsvpYes} · ${r.guestCount}` : t.rsvpNo);
  const maxGuests = invite?.seats ?? content.rsvp.openMaxGuests;
  const [reply, setReply] = useState<Reply | null>(invite?.reply ?? null); // what this guest last sent
  const [attendance, setAttendance] = useState<"yes" | "no">(reply?.attendance ?? "yes");
  const [guests, setGuests] = useState(Math.min(maxGuests, Math.max(1, reply?.guestCount ?? 1)));
  const [result, setResult] = useState<RsvpResult>({ state: reply ? "saved" : "idle", message: "" });
  // The host's own question (allergies, shirt size, boy or girl): choices one per line, or a text box when there are none.
  const choices = t.rsvpChoices.split("\n").map((c) => c.trim()).filter(Boolean);
  const [answer, setAnswer] = useState(reply?.answer ?? "");
  const [closed, setClosed] = useState(false);
  useEffect(() => setClosed(endsAt !== null && Date.now() > endsAt), [endsAt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      invite: invite?.code,
      guestName: invite ? invite.name : String(data.get("guestName") ?? "").trim(),
      attendance,
      guests: attendance === "yes" ? guests : 0,
      phone: String(data.get("phone") ?? "").trim(),
      message: String(data.get("message") ?? "").trim(),
      answer: t.rsvpExtra && attendance === "yes" ? answer.trim() : "",
      website: String(data.get("website") ?? ""),
    };
    if (payload.guestName.length < 2) {
      setResult({ state: "error", message: "Please enter your name." });
      return;
    }
    if (payload.phone && !/^[0-9+()\-\s]{7,30}$/.test(payload.phone)) {
      setResult({ state: "error", message: "Please check your mobile number, or leave it blank." });
      return;
    }
    if (preview) {
      setResult({ state: "error", message: "This is a preview, so replies are not sent from here." });
      return;
    }
    setResult({ state: "loading", message: "Sending your reply…" });
    try {
      const response = sample ? new Response() : await fetch(`/api/w/${slug}/rsvp`, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload),
      });
      if (response.ok) {
        setReply({ attendance, guestCount: payload.guests, phone: payload.phone, message: payload.message, answer: payload.answer });
        setResult({ state: "saved", message: sample ? "This is a sample, so nothing was sent." : attendance === "yes" ? t.rsvpYesMessage : t.rsvpNoMessage });
        if (!invite) { form.reset(); setAnswer(""); }
      } else if (response.status === 403) {
        setClosed(true);
      } else {
        setResult({ state: "error", message: "We couldn't save your response. Please try again." });
      }
    } catch {
      setResult({ state: "error", message: "Connection problem. Please try again." });
    }
  }

  if (closed) return (
    <div className="rsvp-success" role="status">
      <span className="success-ring"><Check size={30} strokeWidth={1.4} /></span>
      <p className="success-title">{t.rsvpThanks}</p>
      <p className="success-copy">{t.rsvpClosed}</p>
    </div>
  );

  if (result.state === "saved") return (
    <div className="rsvp-success" role="status">
      <span className="success-ring"><Check size={30} strokeWidth={1.4} /></span>
      <p className="success-title">{t.rsvpThanks}</p>
      {invite && reply && <p className="rsvp-reply">{summary(reply)}</p>}
      <p className="success-copy">{t.rsvpReceived} {result.message}</p>
      {invite
        ? <button type="button" className="text-button" onClick={() => setResult({ state: "idle", message: "" })}><Pencil size={13} /> {t.rsvpChange}</button>
        : <button type="button" className="text-button" onClick={() => setResult({ state: "idle", message: "" })}>{t.rsvpAnother}</button>}
    </div>
  );

  if (!invite && !content.rsvp.allowOpen) return <p className="success-copy rsvp-link-only">Please open the personal link you received from us to send your reply.</p>;

  return (
    <form onSubmit={submit} className="rsvp-form" noValidate>
      {invite ? (
        <p className="rsvp-for">{t.rsvpFor} <strong>{invite.name}</strong>
          <small>{t.rsvpSeats} {invite.seats}</small></p>
      ) : (
        <div className="field">
          <label className="form-label" htmlFor="guestName">{t.rsvpName}</label>
          <input id="guestName" name="guestName" type="text" placeholder="Enter your name" autoComplete="name" maxLength={100} required minLength={2}
            aria-invalid={result.state === "error" && result.message.includes("name")} />
        </div>
      )}

      <fieldset className="field attending-options">
        <legend className="form-label">{t.rsvpQuestion}</legend>
        <div className="segmented">
          {([["yes", t.rsvpYes], ["no", t.rsvpNo]] as const).map(([value, label]) => (
            <label key={value} className={attendance === value ? "segment selected" : "segment"}>
              <input type="radio" name="attendance" value={value} checked={attendance === value} onChange={() => setAttendance(value)} />
              <span className="segment-dot" aria-hidden="true" />{label}
            </label>
          ))}
        </div>
      </fieldset>

      {attendance === "yes" && maxGuests > 1 && (
        <div className="field">
          <span className="form-label" id="guestCountLabel">{t.rsvpGuests}</span>
          <div className="stepper" role="group" aria-labelledby="guestCountLabel">
            <button type="button" onClick={() => setGuests((g) => Math.max(1, g - 1))} disabled={guests <= 1} aria-label="Fewer guests"><Minus size={18} /></button>
            <output aria-live="polite">{guests}</output>
            <button type="button" onClick={() => setGuests((g) => Math.min(maxGuests, g + 1))} disabled={guests >= maxGuests} aria-label="More guests"><Plus size={18} /></button>
          </div>
        </div>
      )}

      {attendance === "yes" && t.rsvpExtra && (choices.length > 0 ? (
        <fieldset className="field">
          <legend className="form-label">{t.rsvpExtra}</legend>
          <div className="segmented compact">
            {choices.map((c) => (
              <label key={c} className={answer === c ? "segment selected" : "segment"}>
                <input type="radio" name="answer" value={c} checked={answer === c} onChange={() => setAnswer(c)} />
                <span className="segment-dot" aria-hidden="true" />{c}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <div className="field">
          <label className="form-label" htmlFor="answer">{t.rsvpExtra}</label>
          <input id="answer" type="text" maxLength={200} value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </div>
      ))}

      <div className="field">
        <label className="form-label" htmlFor="phone">{t.rsvpPhone}</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxxx" maxLength={30} defaultValue={reply?.phone}
          aria-invalid={result.state === "error" && result.message.includes("mobile")} />
      </div>

      <div className="field">
        <label className="form-label" htmlFor="message">{t.rsvpMessage}</label>
        <textarea id="message" name="message" placeholder={t.rsvpMessageHint} rows={3} maxLength={500} defaultValue={reply?.message} />
      </div>
      <div className="honeypot" aria-hidden="true"><label htmlFor="website">Leave this field empty</label><input type="text" tabIndex={-1} autoComplete="off" name="website" id="website" /></div>
      <button className="gold-button form-submit" type="submit" disabled={result.state === "loading"}>
        <span>{result.state === "loading" ? "Sending…" : reply && invite ? t.rsvpUpdateButton : t.rsvpButton}</span> <Send size={16} strokeWidth={1.6} />
      </button>
      <p className={`form-status ${result.state}`} role="status">{result.message || t.rsvpFoot}</p>
    </form>
  );
}
