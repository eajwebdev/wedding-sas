import { useEffect, useRef, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { deleteDate, peso, saleNote, timeLeft, type Trial } from "@/lib/trial";
import Price from "./Price";

/** Straight to paying for this event: the host's account may have more than one. */
const payUrl = (slug: string) => `/dashboard?${new URLSearchParams({ event: slug, tab: "payment" })}`;

/** Stays on top of an unpaid invitation the whole time. It has no close button on purpose. */
export function TrialBar({ trial, slug }: { trial: Trial; slug: string }) {
  return (
    <aside className="trial-bar" aria-label="Trial invitation">
      {trial.endsAt
        ? <p><strong>TRIAL · {timeLeft(trial.endsAt)}</strong><span>Will be deleted on {deleteDate(trial.endsAt)} if not paid</span></p>
        : <p><strong>NOT PAID YET</strong><span>The host has not paid for this invitation</span></p>}
      <a href={payUrl(slug)}>Pay <Price offer={trial} /></a>
    </aside>
  );
}

/**
 * The reminder on an unpaid invitation: guests can read everything and reply, but this keeps coming back, when the
 * invitation opens, every third section and at the end, so the host pays to make it stop.
 */
export function UnpaidPopup({ trial, opened, sectionIds, couple, slug }: { slug: string; trial: Trial; opened: boolean; sectionIds: string[]; couple: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!opened) return;
    const first = window.setTimeout(() => setOpen(true), 1200); // after the opening screen has faded
    const seen = new Set<string>();
    const watch = [...sectionIds.filter((_, i) => i % 3 === 2), "closing"];
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && !seen.has(e.target.id)) { seen.add(e.target.id); setOpen(true); }
      }
    }, { threshold: 0.35 });
    watch.forEach((id) => { const el = document.getElementById(id); if (el) observer.observe(el); });
    return () => { window.clearTimeout(first); observer.disconnect(); };
  }, [opened, sectionIds.join()]);

  useEffect(() => {
    if (!open) return;
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="unpaid-popup" role="dialog" aria-modal="true" aria-labelledby="unpaid-title" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="locked-card glass">
        <LockKeyhole size={30} strokeWidth={1.4} aria-hidden="true" />
        <h2 id="unpaid-title">This invitation is not paid yet</h2>
        <p>Guests: you can keep reading and send your reply. This message is for the host.</p>
        <p><strong>{couple}:</strong> pay {peso(trial.price)} once to remove these messages.</p>
        {trial.sale && <p className="locked-sale">{saleNote(trial)}</p>}
        {trial.endsAt && <p className="locked-warning">Not paid by {deleteDate(trial.endsAt)}: this invitation, its photos and every reply are deleted for good.</p>}
        <div className="unpaid-actions">
          <button ref={button} type="button" className="gold-button" onClick={() => setOpen(false)}><span>Continue reading</span></button>
          <a className="unpaid-pay" href={payUrl(slug)}>I'm the host: pay <Price offer={trial} /></a>
        </div>
      </div>
    </div>
  );
}
