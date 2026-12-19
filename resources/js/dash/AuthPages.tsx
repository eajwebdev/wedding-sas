import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api } from "./api";
import { loadFonts } from "@/lib/theme";
import { saleEnds, type Offer } from "@/lib/trial";
import { trackThenGo } from "@/lib/pixel";
import { chromeIntent, copyText, escapeToChrome, isInAppBrowser } from "@/components/InAppNotice";
import "../../css/dash.css";

type FieldProps = { name: string; label: string; type?: string; autoComplete?: string; required?: boolean; hint?: string; min?: string; minLength?: number; max?: number; placeholder?: string; defaultValue?: string; inputMode?: "tel"; onValue?: (v: string) => void };
function Field({ name, label, type = "text", required = true, hint, max, onValue, ...rest }: FieldProps) {
  return (
    <div className="d-field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} required={required} maxLength={max ?? (type === "password" ? 72 : type === "email" ? 190 : 60)} onChange={(e) => onValue?.(e.target.value)} {...rest} />
      {hint && <p className="d-hint">{hint}</p>}
    </div>
  );
}

type Session = { user: object | null; google: boolean; signup: { email: string; first: string } | null; pricing: (Offer & { days: number | null }) | null };

function GoogleButton() {
  return (
    <a className="d-button wide d-google" href="/auth/google">
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.7 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" /></svg>
      Continue with Google
    </a>
  );
}

/**
 * People who tap an ad land in Facebook's or Instagram's own browser, where Google refuses to sign in. Android goes
 * straight on to Chrome; iPhone can't be sent there, so it is shown how, and the email form below still works.
 */
function InAppBanner({ auto }: { auto: boolean }) {
  const [kind] = useState(() => (!isInAppBrowser() ? null : /Android/i.test(navigator.userAgent) ? "android" : "ios"));
  const [copied, setCopied] = useState(false);
  // Sign-in only: sign-up works here with an email, and sending ad visitors off to Chrome lost most of them.
  useEffect(() => { if (auto) escapeToChrome(); }, [auto]);
  if (!kind) return null;
  return (
    <div className="d-inapp" role="note">
      {kind === "android" ? <>
        <p><strong>Prefer Google?</strong> Open this page in Chrome to continue with Google.</p>
        <a className="d-button primary" href={chromeIntent()}>Open in Chrome</a>
      </> : <>
        <p><strong>Prefer Google?</strong> Tap <b>···</b>, then <b>Open in browser</b>. Your email works right here too.</p>
        <button type="button" className="d-button" onClick={() => copyText(window.location.href).then(() => setCopied(true)).catch(() => {})}>{copied ? "Link copied" : "Copy link"}</button>
      </>}
    </div>
  );
}

/** Create an account, sign in, and reset a password. */
export default function AuthPages({ page }: { page: string }) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [slug, setSlug] = useState("");
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    loadFonts(["Manrope", "Cormorant Garamond"]);
    if (new URLSearchParams(window.location.search).get("google") === "failed") setError("Google sign-in did not finish. Try again.");
    api<Session>("session").then((r) => {
      if (!r.ok) { setError(r.message); return; }
      if (r.data.user && (page === "login" || page === "create")) { window.location.replace("/dashboard"); return; }
      if (r.data.signup) setFirst(r.data.signup.first);
      setSession(r.data);
    });
  }, [page]);

  // Show the address they will get while they type their names.
  useEffect(() => {
    if (!first.trim() || !second.trim()) { setSlug(""); return; }
    let current = true;
    const id = window.setTimeout(() => api<{ slug: string }>(`slug?${new URLSearchParams({ first, second })}`).then((r) => { if (current && r.ok) setSlug(r.data.slug); }), 350);
    return () => { current = false; window.clearTimeout(id); };
  }, [first, second]);

  async function submit(e: FormEvent<HTMLFormElement>, path: string, done: (data: { message?: string; eventId?: string }) => void) {
    e.preventDefault();
    const body: Record<string, unknown> = Object.fromEntries(new FormData(e.currentTarget));
    if (page === "reset-password") {
      body.token = window.location.pathname.split("/").pop();
      body.email = new URLSearchParams(window.location.search).get("email");
    }
    setPending(true);
    setError("");
    const res = await api<{ message?: string; eventId?: string }>(path, "POST", body);
    setPending(false);
    if (res.ok) done(res.data); else setError(res.message);
  }

  const pricing = session?.pricing;
  const needsGoogle = page === "create" && session?.google && !session.signup;
  const pages: Record<string, { title: string; intro: string; form: ReactNode }> = {
    create: {
      title: session?.signup ? "Last step: your names" : "Create your wedding website free",
      intro: session?.signup ? `Signed in as ${session.signup.email}. Your invitation goes online as soon as you tap Create.` : "Ready in about 60 seconds. It goes online with your names right away, and you can change everything after.",
      form: !session ? null : needsGoogle ? <><GoogleButton /><p className="d-switch-page d-gap">One tap, no password to remember. Already have an invitation? The same button signs you in.</p></> : (
        <form onSubmit={(e) => submit(e, "register", (d) => trackThenGo("CompleteRegistration", "/dashboard", d.eventId))}>
          <div className="d-pair">
            <Field name="first" label="Your first name" autoComplete="given-name" defaultValue={session.signup?.first} onValue={setFirst} />
            <Field name="second" label="Partner's first name" autoComplete="off" onValue={setSecond} />
          </div>
          <p className="d-address" aria-live="polite">{window.location.host}/<b>{slug || "your-names"}</b></p>
          {!session.signup && <>
            <Field name="email" label="Email" type="email" autoComplete="email" />
            <Field name="password" label="Password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters" />
          </>}
          <Field name="phone" label="Mobile number (optional)" type="tel" inputMode="tel" autoComplete="tel" max={30} placeholder="09xx xxx xxxx" required={false} hint="Only if you'd like help from us by text or Viber." />
          <button className="d-button primary wide" disabled={pending}>{pending ? "Creating your invitation…" : "Create my invitation free"}</button>
          <ul className="auth-promise" aria-label="What you get">
            <li>No credit card needed</li>
            <li>Your own link to share right away</li>
            <li>Photos, music, map and RSVPs included</li>
          </ul>
          {!session.signup && <p className="d-switch-page">Already have one? <a href="/login">Sign in</a></p>}
        </form>
      ),
    },
    login: {
      title: "Sign in", intro: "Edit your invitation and see who has replied.",
      form: (
        <>
        {session?.google && <><GoogleButton /><p className="d-or">or use your email</p></>}
        <form onSubmit={(e) => submit(e, "login", () => window.location.assign("/dashboard"))}>
          <Field name="email" label="Email" type="email" autoComplete="email" />
          <Field name="password" label="Password" type="password" autoComplete="current-password" />
          <button className="d-button primary wide" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
          <p className="d-switch-page"><a href="/forgot-password">Forgot your password?</a></p>
          <p className="d-switch-page">No invitation yet? <a href="/create">Create one</a></p>
        </form>
        </>
      ),
    },
    "forgot-password": {
      title: "Reset your password", intro: "We will email you a link to choose a new one.",
      form: (
        <form onSubmit={(e) => submit(e, "forgot", (d) => setNotice(d.message ?? ""))}>
          <Field name="email" label="Email" type="email" autoComplete="email" />
          <button className="d-button primary wide" disabled={pending}>{pending ? "Sending…" : "Email me a link"}</button>
          <p className="d-switch-page"><a href="/login">Back to sign in</a></p>
        </form>
      ),
    },
    "reset-password": {
      title: "Choose a new password", intro: "Then sign in with it.",
      form: (
        <form onSubmit={(e) => submit(e, "reset", () => window.location.assign("/login"))}>
          <Field name="password" label="New password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters" />
          <button className="d-button primary wide" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
        </form>
      ),
    },
  };
  const { title, intro, form } = pages[page] ?? pages.login;

  return (
    <div className="dash auth">
      <a className="auth-photo" href="/" aria-label="Back to the sample invitation"><img src="/images/starter/hand-in-hand.jpg" alt="" /></a>
      <main>
        <a className="auth-back" href="/">See the sample</a>
        <h1>{title}</h1>
        <p className="auth-intro">{intro}</p>
        {page === "login" && <InAppBanner auto />}
        {/* No price before sign-up: it is shown inside, on the dashboard. The terms still say a one-time payment comes after the trial. */}
        {form}
        {page === "create" && pricing && <p className="d-warning d-terms">{pricing.days ? `Free to try for ${pricing.days} ${pricing.days === 1 ? "day" : "days"}.` : "Free to try."} Guests see all of it and can reply. A one-time payment removes the "not paid" messages; you will see the price inside.{pricing.days ? " Not paid in time: everything is deleted." : ""}{pricing.sale ? ` ${pricing.sale.name} is on until ${saleEnds(pricing.sale.endsAt)}.` : ""}</p>}
        {error && <p className="d-error" role="alert">{error}</p>}
        {notice && <p className="d-notice" role="status">{notice}</p>}
        {/* After the form on sign-up: the email form works in an app's browser, Google is the extra option. */}
        {page === "create" && !session?.signup && <InAppBanner auto={false} />}
      </main>
    </div>
  );
}
