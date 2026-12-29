import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { BadgeCheck, BarChart3, Check, ChevronDown, Copy, CreditCard, ExternalLink, Eye, House, Images, Inbox, LayoutList, LogOut, MessageCircle, Palette, PenLine, Power, RefreshCw, Search, Settings as Cog, Store, Trash2, Undo2, Users, X } from "lucide-react";
import { BrandMark } from "@/components/Brand";
import { buildInvitation, type Content, type ContentPhoto, type SectionId } from "@/lib/content";
import { contrast, loadFonts, LOOKS, PALETTES } from "@/lib/theme";
import { monogramText } from "@/lib/emblem";
import { eventHeading, eventOf, EVENTS, fullName, isSamplePhoto } from "@/lib/events";
import starter from "../../content/starter.json";
import { api, setOpenEvent, type MyEvent, type Receipt } from "./api";
import { ColorField, Fields, GalleryField, ListEditor, MoveButtons, moved, NumberField, SelectField, setAt, StyleField, TextField, Toggle, UploadButton, type Edit } from "./controls";
import { CLOSING, OPENING, sectionGroup, type Group } from "./fields";
import EventSwitcher, { EventList } from "./EventSwitcher";
import Guests from "./Guests";
import Overview, { dayCount, daysUntil } from "./Overview";
import { ReceiptReview, type ToReview } from "./MayaPayment";
import { confirmAction, ConfirmHost } from "./confirm";
import PhoneNav from "./PhoneNav";
import { CoupleChat, OwnerInbox } from "./Chat";
import Payment, { TrialBanner } from "./Payment";
import PricingSettings from "./PricingSettings";
import Visitors from "./Visitors";
import { deleteDate, peso, type Trial } from "@/lib/trial";
import "../../css/dash.css";

type User = { name: string; email: string; isOwner: boolean; hasPassword: boolean };
type Fonts = { serif: string[]; sans: string[]; script: string[] };
export type WeddingData = { id: number; slug: string; published: boolean; suspended: boolean; isSample: boolean; trial: Trial | null; paid: boolean; receipt: Receipt | null; toReview: number; content: Content; fonts: Fonts; timezones: string[] };
type Tab = "home" | "basics" | "design" | "photos" | "sections" | "guests" | "settings" | "payment" | "pricing" | "couples" | "chat" | "messages" | "visits";

const TABS: { id: Tab; label: string; Icon: typeof Cog }[] = [
  { id: "home", label: "Overview", Icon: House },
  { id: "basics", label: "Names & date", Icon: PenLine }, { id: "design", label: "Design", Icon: Palette },
  { id: "photos", label: "Photos & music", Icon: Images }, { id: "sections", label: "Text & sections", Icon: LayoutList },
  { id: "guests", label: "Guests", Icon: Users }, { id: "settings", label: "Settings", Icon: Cog },
];

const RESUME = "dash-open";
/** Someone who had to sign in first (from "Pay" on an unpaid invitation) lands on the event and tab they asked for. */
function resume() {
  try {
    const asked = sessionStorage.getItem(RESUME);
    sessionStorage.removeItem(RESUME);
    if (asked && !window.location.search) window.history.replaceState(null, "", `/dashboard${asked}`);
  } catch {}
}
const LAST = "dash-event"; // the event open last time, for coming back without one in the address

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [info, setInfo] = useState<WeddingData | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [saved, setSaved] = useState("");
  const [events, setEvents] = useState<MyEvent[]>([]); // every event of this account
  const [elsewhere, setElsewhere] = useState(0); // unread messages in their other events
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>(() => {
    resume();
    const asked = new URLSearchParams(window.location.search).get("tab");
    return ["payment", "couples", "chat", "messages", "pricing", "visits"].includes(asked ?? "") || TABS.some((t) => t.id === asked) ? (asked as Tab) : "home";
  });
  // Keep the open tab in the address (?tab=visits), so a reload stays on it.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "home") url.searchParams.delete("tab"); else url.searchParams.set("tab", tab);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [tab]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const failed = useRef<Content | null>(null); // autosave waits for a new change after a failed save
  const [previewOpen, setPreviewOpen] = useState(false); // phones: the preview covers the editor
  const [unread, setUnread] = useState(0); // chat messages not read yet
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef<Content | null>(null);
  latest.current = content;
  const savedNow = useRef("");
  savedNow.current = saved;

  useEffect(() => {
    loadFonts(["Manrope", "Cormorant Garamond"]);
    (async () => {
      const session = await api<{ user: User | null; events: MyEvent[] }>("session");
      if (!session.ok) { setError(session.message); return; }
      if (!session.data.user) {
        try { sessionStorage.setItem(RESUME, window.location.search); } catch {}
        window.location.replace("/login");
        return;
      }
      const mine = session.data.events;
      const asked = new URLSearchParams(window.location.search).get("event");
      let last = 0;
      try { last = Number(localStorage.getItem(LAST)); } catch {}
      const chosen = mine.find((e) => e.slug === asked) ?? mine.find((e) => e.id === last) ?? mine[0];
      if (asked && chosen && chosen.slug !== asked) setNotice(`The invitation /${asked} is not in this account (${session.data.user.email}). This is ${chosen.names}.`);
      if (chosen) setOpenEvent(chosen.id);
      setEvents(mine);
      setUser(session.data.user);
      const res = await api<WeddingData>("my/wedding");
      if (!res.ok) { setError(res.message); return; }
      setInfo(res.data);
      setContent(res.data.content);
      setSaved(JSON.stringify(res.data.content));
    })();
  }, []);

  // Keep the open event in the address too (?event=sofia-debut), once there is more than one to tell apart.
  const { id: openId, slug: openSlug } = info ?? {};
  useEffect(() => {
    if (!openId || !openSlug) return;
    try { localStorage.setItem(LAST, String(openId)); } catch {}
    const url = new URL(window.location.href);
    if (events.length > 1) url.searchParams.set("event", openSlug); else url.searchParams.delete("event");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [openId, openSlug, events.length]);

  const dirty = content !== null && JSON.stringify(content) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const post = useCallback((message: object) => frame.current?.contentWindow?.postMessage(message, window.location.origin), []);
  const previewReady = useRef(false);
  const wanted = useRef(""); // the section to jump to once the preview has loaded
  const show = useCallback((id: string) => { if (previewReady.current) post({ type: "show", id }); else wanted.current = id; }, [post]);
  const editorAt = useRef(0);
  const openPreview = () => { editorAt.current = window.scrollY; flushSync(() => setPreviewOpen(true)); };
  const closePreview = () => { flushSync(() => setPreviewOpen(false)); window.scrollTo({ top: editorAt.current, behavior: "instant" }); };
  /** Like show, but also opens the preview where it is hidden behind its button (phones and tablets). */
  const reveal = (id: string) => { if (!frame.current?.offsetWidth) openPreview(); show(id); };
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data?.type === "preview-ready") {
        post({ type: "content", content: latest.current });
        previewReady.current = true;
        if (wanted.current) { post({ type: "show", id: wanted.current }); wanted.current = ""; }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post]);
  useEffect(() => {
    if (!content) return;
    const id = window.setTimeout(() => post({ type: "content", content }), 250);
    return () => window.clearTimeout(id);
  }, [content, post]);

  const set = useCallback((path: string, value: unknown) => setContent((c) => (c ? setAt(c, path, value) : c)), []);

  /**
   * Autosave keeps what is on screen, because the server trims text and would otherwise eat a space mid-word.
   * Pressing Save (or Ctrl+S) also takes the server's cleaned copy, if nothing was typed while it saved.
   */
  const save = useCallback(async (auto = false) => {
    const sent = latest.current;
    if (!sent || busy.current) return false;
    busy.current = true;
    setSaving(true);
    const res = await api<{ content: Content }>("my/wedding", "PUT", { content: sent });
    busy.current = false;
    setSaving(false);
    setError(res.message);
    if (!res.ok) { failed.current = sent; return false; }
    failed.current = null;
    if (auto) { setSaved(JSON.stringify(sent)); return true; }
    setSaved(JSON.stringify(res.data.content));
    setContent((now) => (now === sent ? res.data.content : now)); // keep anything typed while saving
    return true;
  }, []);

  // Save by itself a moment after the last change.
  useEffect(() => {
    if (!dirty || saving || content === failed.current) return;
    const id = window.setTimeout(() => save(true), 1200);
    return () => window.clearTimeout(id);
  }, [content, dirty, saving, save]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  // Unread chat messages for the menu badge and the browser tab title: every 5 seconds, and when coming back to the page.
  // For a couple it also carries a fingerprint of their payment status: when the owner marks them as paid (or switches
  // them off), the details reload so the "Not paid yet" banner goes away without reloading the page.
  const status = useRef<string | null>(null);
  const checkUnread = useCallback(async () => {
    const r = await api<{ unread: number; status?: string; elsewhere?: number }>("messages/unread");
    if (r.status === 404) setError(r.message); // this event was deleted meanwhile
    if (!r.ok) return;
    setUnread(r.data.unread);
    setElsewhere(r.data.elsewhere ?? 0);
    const next = r.data.status;
    if (next === undefined) return;
    if (status.current !== null && status.current !== next) {
      const w = await api<WeddingData>("my/wedding");
      if (w.ok) setInfo((now) => (now ? { ...w.data, content: now.content } : now));
    }
    status.current = next;
  }, []);
  useEffect(() => {
    if (!user) return;
    checkUnread();
    const run = () => { if (!document.hidden) checkUnread(); };
    const timer = window.setInterval(run, 5000);
    document.addEventListener("visibilitychange", run);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", run); };
  }, [user, checkUnread]);

  // "(2) Your invitation" in the browser tab, so a new message is noticed from another tab.
  const baseTitle = useRef(document.title);
  const news = unread + elsewhere;
  useEffect(() => { document.title = news > 0 ? `(${news}) ${baseTitle.current}` : baseTitle.current; }, [news]);

  const refreshEvents = useCallback(async () => {
    const r = await api<{ events: MyEvent[] }>("session");
    if (r.ok && r.data.events.length) setEvents(r.data.events);
  }, []);
  /** Opens another event, or the page to add one. Saves first, then loads a fresh page, so nothing of one event can end up in another. */
  async function leaveTo(url: string) {
    while (busy.current) await new Promise((r) => window.setTimeout(r, 100));
    if (JSON.stringify(latest.current) !== savedNow.current && !(await save())
      && !(await confirmAction({ title: "Leave without saving?", body: "Your latest changes could not be saved. They will be lost.", ok: "Leave", danger: true }))) return;
    setSaved(JSON.stringify(latest.current));
    window.setTimeout(() => window.location.assign(url));
  }

  /** Another kind of event: unsaved typing is saved first, then the server swaps everything not yet changed. */
  async function changeEvent(event: string) {
    if (dirty && !(await save())) return "Your latest changes could not be saved, so nothing was switched. Try again.";
    const res = await api<{ content: Content; trial: Trial | null }>("my/event", "PUT", { event });
    if (!res.ok) return res.message;
    setSaved(JSON.stringify(res.data.content));
    setContent(res.data.content);
    setInfo((i) => i && { ...i, trial: res.data.trial });
    return "";
  }

  async function logout() {
    if (dirty && !(await save()) && !(await confirmAction({ title: "Sign out without saving?", body: "Your latest changes could not be saved. They will be lost.", ok: "Sign out", danger: true }))) return;
    setSaved(JSON.stringify(content));
    await api("logout", "POST");
    window.setTimeout(() => window.location.assign("/login"));
  }

  if (!user || !info || !content) return <div className="dash d-loading"><p className={error ? "d-error" : ""} role="status">{error || "Opening your invitation…"}</p></div>;
  const edit: Edit = { content, set };
  const addEvent = user.isOwner ? undefined : () => leaveTo("/create"); // the owner's account holds only the sample
  // The open event as it is on screen now, not as it was when the list was loaded.
  const mine = events.map((e) => (e.id === info.id ? { ...e, slug: info.slug, event: content.event, names: fullName(content.names), paid: info.paid, unpaid: !!info.trial } : e));
  const tabs = user.isOwner
    ? [...TABS, { id: "couples" as const, label: "All customers", Icon: Store }, { id: "messages" as const, label: "Messages", Icon: Inbox }, { id: "visits" as const, label: "Visitors", Icon: BarChart3 }, { id: "pricing" as const, label: "Price & payments", Icon: CreditCard }]
    : [...TABS, { id: "chat" as const, label: "Chat with us", Icon: MessageCircle }, ...(info.trial || info.paid || tab === "payment" ? [{ id: "payment" as const, label: "Payment", Icon: CreditCard }] : [])];
  const openOther = (e: MyEvent) => leaveTo(`/dashboard?event=${e.slug}`);
  const myEvents = addEvent && <EventList events={mine} current={info.id} onPick={openOther} onAdd={addEvent} />;
  const wide = ["home", "guests", "settings", "payment", "pricing", "couples", "chat", "messages", "visits"].includes(tab);
  const badges: Partial<Record<Tab, number>> = { couples: user.isOwner ? info.toReview : 0, chat: unread, messages: unread };

  return (
    <div className={`dash d-shell ${wide ? "wide" : ""} ${tab === "couples" || tab === "pricing" || tab === "messages" || tab === "visits" ? "admin" : ""} ${tab === "chat" || tab === "messages" ? "chatting" : ""} ${previewOpen && !wide ? "previewing" : ""}`}>
      <header className="d-top">
        <a className="d-brand" href="/" aria-label="EventDay PH home page"><BrandMark size={30} /></a>
        <div className="d-who">{user.isOwner ? <strong>{fullName(content.names)}</strong>
          : <EventSwitcher events={mine} current={info.id} unread={elsewhere} onOpen={refreshEvents} onAdd={addEvent!} onPick={openOther} />}<ShareLink slug={info.slug} /></div>
        <div className="d-top-actions">
          <span className={`d-save-state ${failed.current && dirty ? "bad" : ""}`} role="status">
            {saving ? "Saving…" : !dirty ? <><Check size={14} /> Saved</> : failed.current ? "Not saved" : "Saving soon…"}
          </span>
          {/* Phones: the preview opens from here, so nothing floats over the forms */}
          {!wide && <button type="button" className={`d-button d-preview-toggle ${previewOpen ? "on" : ""}`} onClick={previewOpen ? closePreview : openPreview} aria-pressed={previewOpen}>
            {previewOpen ? <><X size={16} /> Close</> : <><Eye size={16} /> Preview</>}
          </button>}
          <button type="button" className="d-button primary" onClick={() => save()} disabled={!dirty || saving}>{failed.current && dirty ? "Try again" : "Save"}</button>
          <button type="button" className="d-icon-button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
        </div>
      </header>
      <nav className="d-tabs" aria-label="Edit your invitation">
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); setPreviewOpen(false); }}><Icon size={18} strokeWidth={1.7} /> <span>{label}</span>{!!badges[id] && <b className="d-count" aria-label={`${badges[id]} waiting`}>{badges[id]}</b>}</button>
        ))}
        {myEvents}
      </nav>
      <main className="d-main">
        {error && <p className="d-error" role="alert">{error}</p>}
        {notice && <p className="d-warning" role="status">{notice} <button type="button" className="d-link" onClick={() => setNotice("")}>OK</button></p>}
        {info.trial && <TrialBanner trial={info.trial} receipt={info.receipt} onPay={tab === "payment" ? undefined : () => { setTab("payment"); setPreviewOpen(false); }} />}
        {user.isOwner && info.toReview > 0 && tab !== "couples" && <p className="d-notice">{info.toReview === 1 ? "1 payment receipt is" : `${info.toReview} payment receipts are`} waiting for your approval. <button type="button" className="d-link" onClick={() => { setTab("couples"); setPreviewOpen(false); }}>Check now</button></p>}
        {info.suspended && <p className="d-error">Your invitation is switched off for guests. Please contact us.</p>}
        {tab !== "home" && <h2>{tabs.find((x) => x.id === tab)?.label}</h2>}
        {tab === "home" && <Overview info={info} content={content} onChange={(next) => setInfo({ ...info, ...next })} go={(to) => { setTab(to as Tab); setPreviewOpen(false); }} events={myEvents} />}
        {tab === "basics" && <Basics edit={edit} timezones={info.timezones} />}
        {tab === "design" && <Design edit={edit} fonts={info.fonts} show={reveal} />}
        {tab === "photos" && <Photos edit={edit} />}
        {tab === "sections" && <Sections edit={edit} show={show} />}
        {tab === "guests" && <Guests slug={info.slug} question={content.text.rsvpExtra} onPay={info.trial ? () => { setTab("payment"); setPreviewOpen(false); } : undefined} />}
        {tab === "settings" && <Settings info={info} event={content.event} onEvent={changeEvent} hasPassword={user.hasPassword} onChange={(next) => setInfo({ ...info, ...next })} />}
        {tab === "payment" && mine.length > 1 && <p className="d-notice">This payment is for <strong>{fullName(content.names)}</strong> ({eventOf(content.event).label}). Each of your events is paid separately.</p>}
        {tab === "payment" && !user.isOwner && <Payment onAdd={addEvent} trial={info.trial} paid={info.paid} receipt={info.receipt} onReceipt={(receipt) => setInfo((i) => i && { ...i, receipt })} onPaid={() => setInfo((i) => i && { ...i, trial: null, paid: true, receipt: null })} />}
        {tab === "pricing" && user.isOwner && <PricingSettings />}
        {tab === "visits" && user.isOwner && <Visitors />}
        {tab === "couples" && user.isOwner && <Couples onCount={(toReview) => setInfo((i) => i && { ...i, toReview })} />}
        {tab === "chat" && !user.isOwner && <CoupleChat onRead={checkUnread} />}
        {tab === "messages" && user.isOwner && <OwnerInbox onRead={checkUnread} />}
      </main>
      <PhoneNav tabs={tabs} current={tab} badges={badges} owner={user.isOwner} onGo={(id) => { setTab(id as Tab); setPreviewOpen(false); }} onSignOut={logout} onAdd={addEvent} />
      <ConfirmHost />
      <aside className="d-preview" aria-label="Live preview">
        <iframe ref={frame} src={`/${info.slug}?preview=1`} title="Preview of your invitation" />
      </aside>

    </div>
  );
}

function ShareLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/${slug}`;
  const copy = () => (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }).catch(() => window.prompt("Your invitation link", url));
  return (
    <span className="d-share">
      <a href={`/${slug}`} target="_blank" rel="noopener">{window.location.host}/{slug} <ExternalLink size={13} /></a>
      <button type="button" className="d-icon-button" onClick={copy} aria-label="Copy your invitation link" title="Copy link">{copied ? <Check size={15} /> : <Copy size={15} />}</button>
    </span>
  );
}

function Basics({ edit, timezones }: { edit: Edit; timezones: string[] }) {
  const { content: c, set } = edit;
  // What guests see when the wording boxes are empty.
  const auto = buildInvitation({ content: { ...c, date: { ...c.date, display: "", timeDisplay: "" } }, slug: "", sample: false }, true);
  const sameVenue = c.venue.ceremony === c.venue.reception;
  const spec = eventOf(c.event);
  const [firstPlace, secondPlace] = spec.venues ?? ["First", "Second"];
  return <>
    <section className="d-card">
      <h3>{spec.second === "required" ? "Your names" : "Name"}</h3>
      <div className="d-pair">
        <TextField label={spec.names[0]} value={c.names.first} maxLength={60} onChange={(v) => set("names.first", v)} />
        <TextField label={spec.names[1] ?? "Second name (optional)"} value={c.names.second} maxLength={60} onChange={(v) => set("names.second", v)}
          hint={spec.second === "none" ? "For twins or a shared celebration." : undefined} />
      </div>
      <TextField label="Hashtag" value={c.hashtag} onChange={(v) => set("hashtag", v)} hint="Leave it blank to hide it." />
    </section>
    <section className="d-card">
      <h3>Date and time</h3>
      <TextField label={spec.venues ? `${firstPlace} starts` : "Starts"} type="datetime-local" value={c.date.local} onChange={(v) => set("date.local", v.slice(0, 16))}
        hint={auto.startsAt === null ? "Not decided yet? Leave it empty: guests see “to be announced”." : <>
          <strong>{auto.dateText}, {auto.timeText}</strong> · {dayCount(daysUntil(auto.startsAt, c.date.timezone))}<br />The countdown and calendar button follow this. Replies close one day after.
        </>} />
      <TextField label="Date wording (optional)" value={c.date.display} placeholder={auto.dateText} onChange={(v) => set("date.display", v)} />
      <TextField label="Time wording (optional)" value={c.date.timeDisplay} placeholder={auto.timeText} onChange={(v) => set("date.timeDisplay", v)} />
      <div className="d-pair">
        <NumberField label="Guests arrive (minutes before)" value={c.date.arrivalMinutes} min={0} max={720} onChange={(v) => set("date.arrivalMinutes", v)} />
        <NumberField label="Whole event (minutes)" value={c.date.durationMinutes} min={30} max={1440} onChange={(v) => set("date.durationMinutes", v)} />
      </div>
      <SelectField label="Time zone" value={c.date.timezone} options={timezones} onChange={(v) => set("date.timezone", v)} />
    </section>
    <section className="d-card">
      <h3>Venue</h3>
      {(spec.venues || !sameVenue) && <Toggle label={`${firstPlace} and ${secondPlace.toLowerCase()} are in the same place`} checked={sameVenue}
        onChange={(on) => set("venue", { ...c.venue, reception: on ? c.venue.ceremony : `${secondPlace} venue` })} />}
      <TextField label={sameVenue ? "Venue name" : `${firstPlace} venue`} value={c.venue.ceremony}
        onChange={(v) => set("venue", { ...c.venue, ceremony: v, reception: sameVenue ? v : c.venue.reception, name: sameVenue || c.venue.name === c.venue.ceremony ? v : c.venue.name })} />
      {!sameVenue && <TextField label={`${secondPlace} venue`} value={c.venue.reception} onChange={(v) => set("venue.reception", v)} />}
      {!sameVenue && <TextField label="Place shown on the map" value={c.venue.name} onChange={(v) => set("venue.name", v)} />}
      <TextField label="Address" value={c.venue.address} onChange={(v) => set("venue.address", v)} hint="Adds the map and the directions button." />
      <TextField label="Dress code" value={c.dressCode} onChange={(v) => set("dressCode", v)} />
    </section>
  </>;
}

/** Phones: a card that opens with a tap, so long pages stay short. On a laptop or PC it starts open. */
const onPhone = () => window.matchMedia("(max-width: 639px)").matches;
function Fold({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  const [start] = useState(() => open || !onPhone());
  return (
    <details className="d-card d-fold" open={start}>
      <summary><h3>{title}</h3><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="d-fold-body">{children}</div>
    </details>
  );
}

function Design({ edit, fonts, show }: { edit: Edit; fonts: Fonts; show: (id: string) => void }) {
  const { content: c, set } = edit;
  const t = c.theme;
  const drawn = c.style.scene !== "cinema"; // these lay out their own first screen, story and background
  const tooFaint = [
    [contrast(t.text, t.background), "Text on your background"], [contrast(t.accentLight, t.background), "Highlights on your background"], [contrast(t.ink, t.paper), "Text on the card"],
  ].filter(([ratio]) => (ratio as number) < 4.5).map(([, name]) => name);
  // The menus show each choice in its own font.
  useEffect(() => { loadFonts([...fonts.serif, ...fonts.sans, ...fonts.script]); }, [fonts]);
  const [before, setBefore] = useState<Pick<Content, "theme" | "style"> | null>(null); // for undoing a complete look
  const apply = (next: Pick<Content, "theme" | "style">) => { set("theme", next.theme); set("style", next.style); };
  useEffect(() => { loadFonts(LOOKS.map((l) => l.fonts.script)); }, []);
  const family = (v: string) => ({ fontFamily: `'${v}'`, fontSize: 18 });
  return <>
    <section className="d-card">
      <h3>Complete looks</h3>
      <p className="d-hint">One tap sets the colors, fonts, logo and style together. Your words, photos and own logo stay. You can still change anything below.</p>
      <div className="d-looks">
        {/* The design made for this event first */}
        {[...LOOKS].sort((a, b) => Number(b.event === c.event) - Number(a.event === c.event)).map((l) => {
          const { colors } = PALETTES.find((p) => p.name === l.palette)!;
          return (
            <button key={l.name} type="button" style={{ background: colors.background, color: colors.text }}
              onClick={() => { setBefore((b) => b ?? { theme: c.theme, style: c.style }); apply({ theme: { ...colors, ...l.fonts }, style: { ...starter.style, scene: c.style.scene, three: c.style.three, ...l.style } }); }}>
              <strong style={{ color: colors.accentLight, fontFamily: `'${l.fonts.script}', cursive` }}>{monogramText({ ...c, monogram: "" })}</strong><small>{l.name}</small>
            </button>
          );
        })}
      </div>
      {before && <button type="button" className="d-button" onClick={() => { apply(before); setBefore(null); }}><Undo2 size={15} /> Go back to my design</button>}
    </section>
    <section className="d-card">
      <StyleField name="scene" edit={edit} hint="What guests travel through as they scroll. Your words, photos and colors stay the same." />
      {drawn && <StyleField name="three" edit={edit} hint="Real 3D objects that float behind your words and follow the scroll. Every event except weddings starts with its own." />}
    </section>
    <section className="d-card">
      <h3>Photo gallery</h3>
      <p className="d-hint">How your photos move. Tap one to see it in the preview. Guests can tap any photo to see it full screen.</p>
      {!c.sections.some((s) => s.id === "gallery" && s.on) && <p className="d-warning">Your photo gallery is switched off. Turn it on under Text & sections.</p>}
      {window.matchMedia("(prefers-reduced-motion: reduce)").matches && <p className="d-notice">Animations are turned off on this device, so these stay still here. Press play under the gallery to see it move. Guests see it moving by itself.</p>}
      <GalleryField edit={edit} onPick={() => show("gallery")} />
    </section>
    <Fold title="Ready-made palettes">
      <div className="d-palettes">
        {PALETTES.map((p) => (
          <button key={p.name} type="button" aria-pressed={Object.entries(p.colors).every(([k, v]) => t[k as keyof typeof t] === v)} onClick={() => set("theme", { ...t, ...p.colors })}>
            <span aria-hidden="true">{[p.colors.background, p.colors.accent, p.colors.accentLight, p.colors.paper].map((hex, i) => <i key={i} style={{ background: hex }} />)}</span>{p.name}
          </button>
        ))}
      </div>
    </Fold>
    <Fold title="Your own colors">
      {tooFaint.length > 0 && <p className="d-warning">Hard to read: {tooFaint.join(", ").toLowerCase()}. Make one lighter or darker.</p>}
      <div className="d-pair">
        <ColorField label="Background" value={t.background} onChange={(v) => set("theme.background", v)} />
        <ColorField label="Text" value={t.text} onChange={(v) => set("theme.text", v)} />
        <ColorField label="Accent" value={t.accent} onChange={(v) => set("theme.accent", v)} />
        <ColorField label="Highlights" value={t.accentLight} onChange={(v) => set("theme.accentLight", v)} />
        <ColorField label="Deep accent" value={t.accentDeep} onChange={(v) => set("theme.accentDeep", v)} />
        <ColorField label="Button text" value={t.buttonText} onChange={(v) => set("theme.buttonText", v)} />
        <ColorField label="Card" value={t.paper} onChange={(v) => set("theme.paper", v)} />
        <ColorField label="Card text" value={t.ink} onChange={(v) => set("theme.ink", v)} />
      </div>
      <p className="d-hint">The colors your guests should wear are separate: Text & sections, then Color motif & attire.</p>
    </Fold>
    <Fold title="Fonts">
      <SelectField label="Titles" value={t.serif} options={fonts.serif} style={family} onChange={(v) => set("theme.serif", v)} />
      <SelectField label="Small text" value={t.sans} options={fonts.sans} style={family} onChange={(v) => set("theme.sans", v)} />
      <SelectField label="Handwriting" value={t.script} options={fonts.script} style={family} onChange={(v) => set("theme.script", v)} />
    </Fold>
    <Fold title="Logo">
      {c.logo
        ? <div className="d-logo"><img src={c.logo} alt="Your logo" /><button type="button" className="d-button" onClick={() => set("logo", "")}><Trash2 size={15} /> Use our initials instead</button></div>
        : <TextField label="Initials" value={c.monogram} maxLength={12} placeholder={monogramText({ ...c, monogram: "" })} onChange={(v) => set("monogram", v)} hint="Your logo is made from these, in your accent color." />}
      {!c.logo && <><StyleField name="frame" edit={edit} /><StyleField name="letters" edit={edit} /></>}
      <UploadButton kind="logo" label={c.logo ? "Replace logo" : "Upload your own logo"} onDone={(f) => set("logo", f.src)} />
      <p className="d-hint">A PNG with a transparent background looks best.</p>
    </Fold>
    <Fold title="Text style">
      {drawn || <StyleField name="hero" edit={edit} />}
      <StyleField name="names" edit={edit} />
      <StyleField name="size" edit={edit} />
      {drawn || <StyleField name="align" edit={edit} />}
    </Fold>
    <Fold title="Photo style">
      <StyleField name="look" edit={edit} />
      {drawn || <StyleField name="shade" edit={edit} />}
    </Fold>
    <Fold title="Shapes">
      <StyleField name="corners" edit={edit} />
      <StyleField name="cards" edit={edit} />
      <StyleField name="paper" edit={edit} />
      <StyleField name="countdown" edit={edit} />
    </Fold>
    <Fold title="Effects">
      <StyleField name="falling" edit={edit} />
      <StyleField name="motion" edit={edit} hint="Open your invitation link to see this one. The preview shows everything at once." />
      <Toggle label="Opening screen" hint="Guests tap a button to open the invitation" checked={c.effects.gate} onChange={(v) => set("effects.gate", v)} />
      {drawn || <Toggle label="Floating gold dust" checked={c.effects.dust} onChange={(v) => set("effects.dust", v)} />}
      <Toggle label="Move with the phone or mouse" checked={c.effects.tilt} onChange={(v) => set("effects.tilt", v)} />
    </Fold>
  </>;
}

function Photos({ edit }: { edit: Edit }) {
  const { content: c, set } = edit;
  const list = useRef(c.photos);
  list.current = c.photos;
  const save = (photos: ContentPhoto[]) => { list.current = photos; set("photos", photos); };
  const change = (i: number, next: Partial<ContentPhoto>) => save(c.photos.map((p, j) => (j === i ? { ...p, ...next } : p)));
  const starters = c.photos.some((p) => isSamplePhoto(p.src));
  return <>
    <section className="d-card">
      <h3>Photos</h3>
      <p className="d-hint">Tap a photo where your faces are, so phones never crop you out. Up to 40 photos; 6 to 12 look best.</p>
      <UploadButton kind="photo" label="Add photos" multiple onDone={(f) => {
        // The first real photo replaces the sample pictures.
        const keep = list.current.filter((p) => !isSamplePhoto(p.src));
        if (keep.length < 40) save([...keep, { src: f.src, label: "", width: f.width ?? 1600, height: f.height ?? 1067, x: 0.5, y: 0.4, backdrop: true, gallery: true }]);
      }} />
      {starters && <p className="d-hint">These are AI-made sample photos. They disappear when you add your first photo.</p>}
      <div className="d-photos">
        {c.photos.map((p, i) => (
          <div key={p.src} className="d-item">
            <button type="button" className="d-focus" aria-label={`Photo ${i + 1}: tap where your faces are`} onClick={(e) => {
              if (e.detail === 0) return; // keyboard: no position to read
              const r = e.currentTarget.getBoundingClientRect();
              change(i, { x: Math.round(((e.clientX - r.left) / r.width) * 100) / 100, y: Math.round(((e.clientY - r.top) / r.height) * 100) / 100 });
            }}>
              <img src={p.src} alt="" loading="lazy" /><i style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />
            </button>
            <div>
              <div className="d-item-head">
                <span>{i + 1}</span>
                <MoveButtons index={i} count={c.photos.length} name={`photo ${i + 1}`} onMove={(by) => save(moved(c.photos, i, by))} />
                <button type="button" className="d-icon-button danger" onClick={() => save(c.photos.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}><Trash2 size={16} /></button>
              </div>
              <TextField label="Caption" value={p.label} onChange={(v) => change(i, { label: v })} />
              <Toggle label="In the gallery" checked={p.gallery} onChange={(v) => change(i, { gallery: v })} />
              <Toggle label="In the moving background" checked={p.backdrop} onChange={(v) => change(i, { backdrop: v })} />
            </div>
          </div>
        ))}
      </div>
    </section>
    <Fold title="Music">
      {c.media.music ? <><audio controls src={c.media.music} /><button type="button" className="d-button" onClick={() => set("media.music", "")}><Trash2 size={15} /> Remove song</button></>
        : <p className="d-hint">Plays when a guest taps the opening button. MP3, up to 20 MB.</p>}
      <UploadButton kind="music" label={c.media.music ? "Replace song" : "Add a song"} onDone={(f) => set("media.music", f.src)} />
    </Fold>
    <Fold title="Link preview">
      <p className="d-hint">What people see when you send your link on Messenger or Facebook.</p>
      <TextField label="Title" value={c.text.shareTitle} placeholder={eventHeading(c, "title")} onChange={(v) => set("text.shareTitle", v)} />
      <TextField label="Description" area value={c.text.shareDescription} placeholder="You're invited to celebrate with us" maxLength={300} onChange={(v) => set("text.shareDescription", v)} />
      {c.media.shareImage && <div className="d-logo"><img src={c.media.shareImage} alt="Link preview" /><button type="button" className="d-button" onClick={() => set("media.shareImage", "")}><Trash2 size={15} /> Use my first photo</button></div>}
      <UploadButton kind="photo" label="Choose a picture" onDone={(f) => set("media.shareImage", f.src)} />
    </Fold>
    <Fold title="360° panorama (optional)">
      <p className="d-hint">A 2:1 photo from a drone or 360 camera. It surrounds your photo gallery.</p>
      {c.media.panorama && <div className="d-logo"><img src={c.media.panorama} alt="Panorama" /><button type="button" className="d-button" onClick={() => set("media.panorama", "")}><Trash2 size={15} /> Remove</button></div>}
      <UploadButton kind="photo" label="Upload panorama" onDone={(f) => set("media.panorama", f.src)} />
    </Fold>
  </>;
}

function Sections({ edit, show }: { edit: Edit; show: (id: string) => void }) {
  const { content: c, set } = edit;
  const [open, setOpen] = useState("");
  const toggle = (id: string) => { setOpen(open === id ? "" : id); if (open !== id) show(id); };
  const head = (g: Group) => (
    <button type="button" className="d-section-name" aria-expanded={open === g.id} onClick={() => toggle(g.id)}><ChevronDown size={18} /><span>{g.name}<small>{g.about}</small></span></button>
  );
  /** The rarely changed wording. In the gallery, only what the chosen style shows: the 3D camera's labels, or the button of the long ones. */
  const more = (g: Group) => (g.main === undefined ? [] : g.fields.slice(g.main)).filter((f) => g.id !== "gallery"
    || (f.path === "text.galleryMore" ? ["bubbles", "line"].includes(c.style.gallery) : c.style.gallery === "ring"));
  const body = (g: Group) => open === g.id && (
    <div className="d-section-body">
      <Fields specs={g.fields.slice(0, g.main ?? g.fields.length)} edit={edit} />
      {g.id === "rsvp" && <>
        <Toggle label="Anyone with the link can reply" hint="Off: only guests with a personal link can reply" checked={c.rsvp.allowOpen} onChange={(v) => set("rsvp.allowOpen", v)} />
        <NumberField label="Most guests per reply (without a personal link)" value={c.rsvp.openMaxGuests} min={1} max={20} onChange={(v) => set("rsvp.openMaxGuests", v)} />
      </>}
      {g.lists?.map((l) => <ListEditor key={l.path} spec={l} edit={edit} />)}
      {more(g).length > 0 && (
        <details className="d-more">
          <summary>More wording <small>labels, buttons and rarely seen messages</small></summary>
          <Fields specs={more(g)} edit={edit} />
        </details>
      )}
    </div>
  );
  return <>
    <p className="d-hint">Open a section to change its words; the preview jumps to it. Use the arrows to reorder, and the switch to hide one.</p>
    <div className="d-section">{<div className="d-section-head">{head(OPENING)}</div>}{body(OPENING)}</div>
    {c.sections.map((s, i) => {
      const g = sectionGroup(s.id as SectionId, c.event);
      return (
        <div key={s.id} className={`d-section ${s.on ? "" : "off"}`}>
          <div className="d-section-head">
            {head(g)}
            <MoveButtons index={i} count={c.sections.length} name={g.name} onMove={(by) => set("sections", moved(c.sections, i, by))} />
            <Toggle label="" name={`Show ${g.name}`} checked={s.on} onChange={(on) => set("sections", c.sections.map((x, j) => (j === i ? { ...x, on } : x)))} />
          </div>
          {body(g)}
        </div>
      );
    })}
    <div className="d-section"><div className="d-section-head">{head(CLOSING)}</div>{body(CLOSING)}</div>
  </>;
}

function Settings({ info, event, onEvent, hasPassword, onChange }: { info: WeddingData; event: string; onEvent: (event: string) => Promise<string>; hasPassword: boolean; onChange: (next: Partial<WeddingData>) => void }) {
  const [slug, setSlug] = useState(info.slug);
  const [note, setNote] = useState({ ok: true, text: "" });
  const [eventNote, setEventNote] = useState({ ok: true, text: "" });
  async function switchEvent(to: string) {
    if (to === event || !(await confirmAction({ title: `Change this to a ${EVENTS[to].noun} invitation?`, ok: "Change event",
      body: "Sample words, sample photos and design you have not touched switch to the new event. Names, date, venue and everything you typed stay." + (info.trial ? " If the new event has another price, that one applies." : "") }))) return;
    const problem = await onEvent(to);
    setEventNote({ ok: !problem, text: problem || `This is now a ${EVENTS[to].noun} invitation.` });
  }
  const [passwordNote, setPasswordNote] = useState({ ok: true, text: "" });
  async function update(body: object, done: string) {
    const res = await api<{ slug: string; published: boolean }>("my/settings", "PUT", body);
    if (res.ok) onChange(res.data);
    setNote({ ok: res.ok, text: res.ok ? done : res.message });
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const res = await api("my/password", "PUT", Object.fromEntries(new FormData(form)));
    if (res.ok) form.reset();
    setPasswordNote({ ok: res.ok, text: res.ok ? "Password changed." : res.message });
  }
  return <>
    <section className="d-card">
      <h3>Your address</h3>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (slug !== info.slug && await confirmAction({ title: "Change your address?", body: "Links you already sent will stop working.", ok: "Change address", danger: true })) update({ slug }, "Address changed. Send your guests the new link.");
      }}>
        <TextField label={`${window.location.host}/`} value={slug} maxLength={80} onChange={(v) => setSlug(v.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, ""))} hint="Small letters, numbers and dashes. Change it before you send your invitations." />
        <button className="d-button" disabled={slug === info.slug}>Change address</button>
      </form>
      <Toggle label="Guests can open the invitation" hint="Off: only you can see it" checked={info.published} onChange={(published) => update({ published }, published ? "Your invitation is online." : "Your invitation is hidden from guests.")} />
      {note.text && <p className={note.ok ? "d-notice" : "d-error"} role="status">{note.text}</p>}
    </section>
    {!info.isSample && <section className="d-card">
      <h3>Kind of event</h3>
      <p className="d-hint">Picked the wrong one? Change it here.</p>
      <div className="d-choice"><div>{Object.entries(EVENTS).map(([id, e]) => <button key={id} type="button" aria-pressed={id === event} onClick={() => switchEvent(id)}>{e.label}</button>)}</div></div>
      {eventNote.text && <p className={eventNote.ok ? "d-notice" : "d-error"} role="status">{eventNote.text}</p>}
    </section>}
    {hasPassword && <section className="d-card">
      <h3>Password</h3>
      <form onSubmit={password}>
        <div className="d-field"><label htmlFor="p-current">Current password</label><input id="p-current" name="current" type="password" autoComplete="current-password" required /></div>
        <div className="d-field"><label htmlFor="p-new">New password</label><input id="p-new" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></div>
        <button className="d-button">Change password</button>
      </form>
      {passwordNote.text && <p className={passwordNote.ok ? "d-notice" : "d-error"} role="status">{passwordNote.text}</p>}
    </section>}
  </>;
}

type Couple = { id: number; account: string; accountEvents: number; event: string; slug: string; names: string; email: string; date: string; replies: number; published: boolean; suspended: boolean; isSample: boolean; plan: string; createdAt: string; updatedAt: string; phone: string; address: string; paid: boolean; trial: Trial | null; receipt: ToReview | null; payment: { id: number; amount: number; paidAt: string; hasReceipt: boolean; reference: string | null } | null; interest: { percent: number; done: string[]; missing: string[] } };
type CoupleShow = "all" | "receipt" | "unpaid" | "interested" | "paid" | "off";
/** Unpaid, but already made at least half of the invitation their own: the couples worth a message. */
const INTERESTED = 50;
const COUPLE_SHOW: [CoupleShow, string][] = [["all", "All"], ["receipt", "Receipts to approve"], ["unpaid", "Not paid"], ["interested", "Interested, not paid"], ["paid", "Paid"], ["off", "Switched off"]];
type CoupleSort = "attention" | "interest" | "recent" | "newest" | "oldest" | "wedding" | "name";
const COUPLE_SORT: [CoupleSort, string][] = [["attention", "Needs you first"], ["interest", "Most interested"], ["recent", "Last changed"], ["newest", "Newest sign-ups"], ["oldest", "Oldest sign-ups"], ["wedding", "Event date, soonest"], ["name", "Name, A to Z"]];
const PER_PAGE = 20;
const RECEIPTS_SHOWN = 5;
const joined = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" });
const coupleState = (c: Couple): CoupleShow => (c.receipt ? "receipt" : c.trial ? "unpaid" : "paid");
const inGroup = (c: Couple, show: CoupleShow) => show === "all" || (show === "off" ? c.suspended
  : show === "interested" ? !c.isSample && !!c.trial && c.interest.percent >= INTERESTED : !c.isSample && coupleState(c) === show);
/** What needs you first: receipts, then unpaid (soonest to be deleted), then paid; the home page sample last. */
const rank = (c: Couple) => (c.isSample ? 3 : c.receipt ? 0 : c.trial ? 1 : 2);
const SORTERS: Record<CoupleSort, (a: Couple, b: Couple) => number> = {
  attention: (a, b) => rank(a) - rank(b) || (a.trial?.endsAt ?? "").localeCompare(b.trial?.endsAt ?? "") || b.id - a.id,
  interest: (a, b) => b.interest.percent - a.interest.percent || b.updatedAt.localeCompare(a.updatedAt),
  recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  newest: (a, b) => b.id - a.id,
  oldest: (a, b) => a.id - b.id,
  // Weddings still ahead first, soonest on top; past ones and those without a date after.
  wedding: (a, b) => {
    const today = new Date().toISOString().slice(0, 10);
    const key = (c: Couple) => (!c.date ? "3" : c.date.slice(0, 10) >= today ? `1${c.date}` : `2${c.date}`);
    return key(a).localeCompare(key(b)) || b.id - a.id;
  },
  name: (a, b) => a.names.localeCompare(b.names, "en", { sensitivity: "base" }),
};
const foldText = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** How much of the invitation the couple changed from the starter. Hover or tap for what they did and did not do yet. */
function InterestBar({ c }: { c: Couple }) {
  const { percent, done, missing } = c.interest;
  const level = percent >= INTERESTED ? "high" : percent >= 20 ? "mid" : "low";
  const about = `${done.length ? `Done: ${done.join(", ")}.` : "Nothing changed yet."}${missing.length ? ` Not yet: ${missing.join(", ")}.` : ""}`;
  return (
    <div className={`d-interest ${level}`} title={about}>
      <span className="d-interest-bar" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>
      <span><strong>{percent}%</strong><span className="d-interest-word"> made their own</span></span>
      <span className="d-sr">{about}</span>
    </div>
  );
}

function CoupleStatus({ c }: { c: Couple }) {
  if (c.isSample) return <span className="d-pill plain">Home page sample</span>;
  const p = c.payment;
  const pay = c.paid ? <>
    <span className="d-pill good">Paid</span>
    {p && <span className="d-paid-note">
      {peso(p.amount)} · {new Date(p.paidAt).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}
      {p.reference && <> · Ref {p.reference}</>}
      {p.hasReceipt && <> · <a href={`/api/owner/payments/${p.id}/receipt`} target="_blank" rel="noopener">View receipt</a></>}
    </span>}
  </> : c.receipt ? <span className="d-pill warn">Receipt to approve</span>
    : c.trial ? <span className="d-pill bad">Not paid</span> : <span className="d-pill good">Free</span>;
  return <>{pay}{c.suspended && <span className="d-pill bad">Switched off</span>}</>;
}

function Couples({ onCount }: { onCount: (toReview: number) => void }) {
  const [list, setList] = useState<Couple[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [showing, setShowing] = useState<CoupleShow>("all");
  const [sort, setSort] = useState<CoupleSort>("attention");
  const [page, setPage] = useState(0);
  const [allReceipts, setAllReceipts] = useState(false);
  const [busy, setBusy] = useState(0);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // A failed refresh keeps the list already on screen and says how old it is, instead of emptying the page.
  const load = useCallback(async () => {
    setLoading(true);
    const r = await api<{ weddings: Couple[] }>("owner/weddings");
    setLoading(false);
    if (!r.ok) { setError(`Could not refresh: ${r.message}`); return; }
    setError("");
    setList(r.data.weddings);
    setUpdated(new Date());
    onCount(r.data.weddings.filter((w) => w.receipt).length);
  }, []);
  // New sign-ups and receipts show up by themselves: every minute while this is open, and on coming back to the page.
  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  // A new search, filter or order starts again from the first page.
  useEffect(() => setPage(0), [query, showing, sort]);
  async function run(c: Couple, path: string, method: string, body?: unknown) {
    setBusy(c.id);
    const res = await api(path, method, body);
    setBusy(0);
    if (!res.ok) setError(res.message);
    await load();
    if (!res.ok) setError(res.message);
  }
  async function suspend(c: Couple) {
    if (!c.suspended && !(await confirmAction({ title: `Switch off ${c.names}?`, body: `Guests can no longer open /${c.slug}. Nothing is deleted, and you can switch it on again.`, ok: "Switch off", danger: true }))) return;
    run(c, `owner/weddings/${c.id}`, "PUT", { suspended: !c.suspended });
  }
  async function remove(c: Couple) {
    const others = c.accountEvents - 1;
    if (!(await confirmAction({ title: `Delete ${c.names} for good?`, danger: true, ok: "Delete everything", type: c.slug,
      body: `${others ? `Their account and ${others === 1 ? "other event stay" : `${others} other events stay`}. This removes` : "This removes their account,"} the invitation at /${c.slug}, every guest link and reply, payments and receipts, chat messages, and all uploaded photos, music and logos. It cannot be undone.` }))) return;
    run(c, `owner/weddings/${c.id}`, "DELETE");
  }
  async function markPaid(c: Couple) {
    if (!(await confirmAction({ title: `Mark ${c.names} as paid?`, body: "Use this when they paid you another way, like cash or bank transfer. The \"not paid\" messages disappear right away.", ok: "Mark as paid" }))) return;
    run(c, `owner/weddings/${c.id}/paid`, "POST");
  }
  function turn(to: number) {
    setPage(to);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (list === null) return <p className={error ? "d-error" : "d-hint"} role="status">{error || "Loading customers…"}</p>;
  const couples = list.filter((c) => !c.isSample);
  const waiting = list.filter((c) => c.receipt).sort((a, b) => a.receipt!.id - b.receipt!.id);
  const stats: [string, number][] = [
    ["Customers", new Set(couples.map((c) => c.email)).size], ["Paid", couples.filter((c) => c.paid).length],
    ["Not paid", couples.filter((c) => c.trial && !c.receipt).length], ["Receipts to approve", waiting.length],
  ];
  const q = foldText(query.trim());
  const searched = list.filter((c) => !q || foldText([c.names, c.account, c.slug, eventOf(c.event).label, c.email, c.phone, c.address].join(" ")).includes(q));
  const shown = searched.filter((c) => inGroup(c, showing)).sort((a, b) => Number(a.isSample) - Number(b.isSample) || SORTERS[sort](a, b)); // the sample always last
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const onPage = shown.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const receipts = allReceipts ? waiting : waiting.slice(0, RECEIPTS_SHOWN);

  return <>
    <div className="d-couples-bar">
      <dl className="d-stats">{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="d-refresh">
        <button type="button" className="d-button" disabled={loading} onClick={load}><RefreshCw size={15} className={loading ? "d-spin" : ""} /> {loading ? "Refreshing…" : "Refresh"}</button>
        {updated && <small>Updated {updated.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}</small>}
      </div>
    </div>
    {waiting.length > 0 && (
      <section className="d-card">
        <h3>Receipts to approve ({waiting.length})</h3>
        <p className="d-hint">Oldest first. A picture can be edited: check that the money is really in your Maya account before you approve.</p>
        <ul className="d-rows d-receipts">{receipts.map((c) => <ReceiptReview key={c.receipt!.id} receipt={c.receipt!} names={c.names} slug={c.slug} phone={c.phone} onDone={load} />)}</ul>
        {waiting.length > RECEIPTS_SHOWN && <button type="button" className="d-button" onClick={() => setAllReceipts((v) => !v)}>{allReceipts ? "Show fewer" : `Show all ${waiting.length} receipts`}</button>}
      </section>
    )}
    <div className="d-card d-filter" ref={top}>
      <div className="d-couple-tools">
        <div className="d-search"><Search size={17} aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, event, email or phone" aria-label="Find a customer" /></div>
        <label className="d-sort"><span>Order</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as CoupleSort)}>{COUPLE_SORT.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
      </div>
      <div className="d-chips" role="group" aria-label="Show">
        {COUPLE_SHOW.map(([id, label]) => <button key={id} type="button" aria-pressed={showing === id} onClick={() => setShowing(id)}>{label} <span className="d-chip-count">{searched.filter((c) => inGroup(c, id)).length}</span></button>)}
      </div>
    </div>
    <section className="d-card">
      {error && <p className="d-error" role="alert">{error}</p>}
      {shown.length === 0 ? <p className="d-hint">{list.length ? "No customers match." : "No customers yet."}</p> : <>
        <p className="d-hint" role="status">{shown.length > PER_PAGE ? `Showing ${at * PER_PAGE + 1} to ${at * PER_PAGE + onPage.length} of ${shown.length}` : `${shown.length} ${shown.length === 1 ? "invitation" : "invitations"}`}</p>
        <ul className="d-rows d-couples">
          {/* On a laptop or PC this is a table: one column per kind of detail. On a phone each couple is a stacked card. */}
          <li className="d-couples-head" aria-hidden="true"><span>Customer</span><span>Contact</span><span>Made their own</span><span>Dates</span><span>Replies</span><span /></li>
          {onPage.map((c) => (
            <li key={c.id}>
              <div className="d-c-who">
                <div className="d-couple-head"><strong>{c.names}</strong><CoupleStatus c={c} /></div>
                <small><a href={`/${c.slug}`} target="_blank" rel="noopener">/{c.slug} <ExternalLink size={12} aria-hidden="true" /></a>{!c.suspended && !c.published && " · Hidden by the customer"}</small>
              </div>
              <div className="d-c-contact">
                {c.accountEvents > 1 && <small>{c.account}: {c.accountEvents} events</small>}
                <small><a href={`mailto:${c.email}`}>{c.email}</a></small>
                {c.phone && <small><a href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`}>{c.phone}</a></small>}
                {c.address && <small>{c.address}</small>}
              </div>
              <div className="d-c-interest">{c.isSample ? <small>Sample</small> : <InterestBar c={c} />}</div>
              <div className="d-c-dates">
                <small>{c.date ? `${eventOf(c.event).label} ${c.date.slice(0, 10)}` : `${eventOf(c.event).label}, no date yet`}</small>
                <small>Signed up {joined.format(new Date(c.createdAt))}</small>
                {!c.isSample && <small>Last change {joined.format(new Date(c.updatedAt))}</small>}
                {c.trial?.endsAt && !c.receipt && <small className="d-bad-text">Deleted {deleteDate(c.trial.endsAt)} if not paid</small>}
              </div>
              <div className="d-c-replies"><small><strong>{c.replies}</strong> {c.replies === 1 ? "reply" : "replies"}</small></div>
              <div className="d-couple-actions">
                {!c.isSample && c.trial && !c.receipt && <button type="button" className="d-button primary" disabled={busy === c.id} onClick={() => markPaid(c)}><BadgeCheck size={15} /> Mark as paid</button>}
                {!c.isSample && <button type="button" className="d-button" disabled={busy === c.id} onClick={() => suspend(c)}><Power size={15} /> {c.suspended ? "Switch on" : "Switch off"}</button>}
                {!c.isSample && <button type="button" className="d-button d-delete" disabled={busy === c.id} onClick={() => remove(c)}><Trash2 size={15} /> Delete</button>}
              </div>
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <nav className="d-pages" aria-label="Pages">
            <button type="button" className="d-button" disabled={at === 0} onClick={() => turn(at - 1)}>Previous</button>
            <span>Page {at + 1} of {pages}</span>
            <button type="button" className="d-button" disabled={at >= pages - 1} onClick={() => turn(at + 1)}>Next</button>
          </nav>
        )}
      </>}
    </section>
  </>;
}