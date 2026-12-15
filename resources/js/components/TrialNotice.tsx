import { LockKeyhole } from "lucide-react";
import { deleteDate, peso, timeLeft, type Trial } from "@/lib/trial";

/** Stays on top of an unpaid invitation the whole time. It has no close button on purpose. */
export function TrialBar({ trial }: { trial: Trial }) {
  return (
    <aside className="trial-bar" aria-label="Trial invitation">
      {trial.endsAt
        ? <p><strong>TRIAL · {timeLeft(trial.endsAt)}</strong><span>Will be deleted on {deleteDate(trial.endsAt)} if not paid</span></p>
        : <p><strong>NOT PAID YET</strong><span>Only the first half is open</span></p>}
      <a href="/dashboard?tab=payment">Pay {peso(trial.price)}</a>
    </aside>
  );
}

/** Where the scrolling stops until the invitation is paid. */
export function LockedHalf({ trial }: { trial: Trial }) {
  return (
    <section className="panel locked-panel" id="locked">
      <div className="locked-card glass">
        <LockKeyhole size={30} strokeWidth={1.4} aria-hidden="true" />
        <h2>Pay {peso(trial.price)} to continue</h2>
        <p>You have reached the halfway point. The other half of this invitation, including the RSVP form, opens after a one-time payment of {peso(trial.price)}.</p>
        {trial.endsAt && <p className="locked-warning">Not paid by {deleteDate(trial.endsAt)}: this invitation, its photos and its guest list are deleted for good.</p>}
        <a className="gold-button" href="/dashboard?tab=payment"><span>Pay {peso(trial.price)}</span></a>
        <small>Are you a guest? Please check back soon.</small>
      </div>
    </section>
  );
}
