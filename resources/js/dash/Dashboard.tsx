import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BadgeCheck, Check, ChevronDown, Copy, CreditCard, ExternalLink, Eye, House, Images, LayoutList, LogOut, Palette, PenLine, Settings as Cog, Store, Trash2, Undo2, Users, X } from "lucide-react";
import { buildInvitation, type Content, type ContentPhoto, type SectionId } from "@/lib/content";
import { contrast, loadFonts, LOOKS, PALETTES } from "@/lib/theme";
import { monogramText } from "@/lib/emblem";
import starter from "../../content/starter.json";
import { api } from "./api";
import { ColorField, Fields, ListEditor, MoveButtons, moved, NumberField, SelectField, setAt, StyleField, TextField, Toggle, UploadButton, type Edit } from "./controls";
import { CLOSING, OPENING, SECTION_GROUPS, type Group } from "./fields";
import Guests from "./Guests";
import Overview, { dayCount, daysUntil } from "./Overview";
import Payment, { PricingSettings, TrialBanner } from "./Payment";
import { deleteDate, type Trial } from "@/lib/trial";
import "../../css/dash.css";

type User = { name: string; email: string; isOwner: boolean; hasPassword: boolean };
type Fonts = { serif: string[]; sans: string[]; script: string[] };
export type WeddingData = { slug: string; published: boolean; suspended: boolean; isSample: boolean; trial: Trial | null; paid: boolean; content: Content; fonts: Fonts; timezones: string[] };
type Tab = "home" | "basics" | "design" | "photos" | "sections" | "guests" | "settings" | "payment" | "pricing" | "couples";

const TABS: { id: Tab; label: string; Icon: typeof Cog }[] = [
  { id: "home", label: "Overview", Icon: House },
  { id: "basics", label: "Names & date", Icon: PenLine }, { id: "design", label: "Design", Icon: Palette },
  { id: "photos", label: "Photos & music", Icon: Images }, { id: "sections", label: "Text & sections", Icon: LayoutList },
  { id: "guests", label: "Guests", Icon: Users }, { id: "settings", label: "Settings", Icon: Cog },
];

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [info, setInfo] = useState<WeddingData | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState<Tab>(() => {
    const asked = new URLSearchParams(window.location.search).get("tab");
    return asked === "payment" || TABS.some((t) => t.id === asked) ? (asked as Tab) : "home";
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const failed = useRef<Content | null>(null); // autosave waits for a new change after a failed save
  const [previewOpen, setPreviewOpen] = useState(false); // phones: the preview covers the editor
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef<Content | null>(null);
  latest.current = content;

  useEffect(() => {
    loadFonts(["Manrope", "Cormorant Garamond"]);
    (async () => {
      const session = await api<{ user: User | null }>("session");
      if (!session.ok) { setError(session.message); return; }
      if (!session.data.user) { window.location.replace("/login"); return; }
      setUser(session.data.user);
      const res = await api<WeddingData>("my/wedding");
      if (!res.ok) { setError(res.message); return; }
      setInfo(res.data);
      setContent(res.data.content);
      setSaved(JSON.stringify(res.data.content));
    })();
  }, []);

  const dirty = content !== null && JSON.stringify(content) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const post = useCallback((message: object) => frame.current?.contentWindow?.postMessage(message, window.location.origin), []);
  const show = useCallback((id: string) => post({ type: "show", id }), [post]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data?.type === "preview-ready") post({ type: "content", content: latest.current });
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

  async function logout() {
    if (dirty && !(await save()) && !window.confirm("Your latest changes could not be saved. Sign out anyway?")) return;
    setSaved(JSON.stringify(content));
    await api("logout", "POST");
    window.setTimeout(() => window.location.assign("/login"));
  }

  if (!user || !info || !content) return <div className="dash d-loading"><p className={error ? "d-error" : ""} role="status">{error || "Opening your invitation…"}</p></div>;
  const edit: Edit = { content, set };
  const tabs = user.isOwner ? [...TABS, { id: "couples" as const, label: "All couples", Icon: Store }, { id: "pricing" as const, label: "Price & payments", Icon: CreditCard }]
    : info.trial || info.paid || tab === "payment" ? [...TABS, { id: "payment" as const, label: "Payment", Icon: CreditCard }] : TABS;
  const wide = ["home", "guests", "settings", "payment", "pricing", "couples"].includes(tab);

  return (
    <div className={`dash d-shell ${wide ? "wide" : ""} ${previewOpen && !wide ? "previewing" : ""}`}>
      <header className="d-top">
        <div className="d-who"><strong>{content.names.first} & {content.names.second}</strong><ShareLink slug={info.slug} /></div>
        <div className="d-top-actions">
          <span className={`d-save-state ${failed.current && dirty ? "bad" : ""}`} role="status">
            {saving ? "Saving…" : !dirty ? <><Check size={14} /> Saved</> : failed.current ? "Not saved" : "Saving soon…"}
          </span>
          <button type="button" className="d-button primary" onClick={() => save()} disabled={!dirty || saving}>{failed.current && dirty ? "Try again" : "Save"}</button>
          <button type="button" className="d-icon-button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
        </div>
      </header>
      <nav className="d-tabs" aria-label="Edit your invitation">
        {tabs.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); setPreviewOpen(false); }}><Icon size={18} strokeWidth={1.7} /> <span>{label}</span></button>
        ))}
      </nav>
      <main className="d-main">
        {error && <p className="d-error" role="alert">{error}</p>}
        {info.trial && <TrialBanner trial={info.trial} onPay={tab === "payment" ? undefined : () => { setTab("payment"); setPreviewOpen(false); }} />}
        {info.suspended && <p className="d-error">Your invitation is switched off for guests. Please contact us.</p>}
        {tab !== "home" && <h2>{tabs.find((x) => x.id === tab)?.label}</h2>}
        {tab === "home" && <Overview info={info} content={content} onChange={(next) => setInfo({ ...info, ...next })} go={(to) => { setTab(to as Tab); setPreviewOpen(false); }} />}
        {tab === "basics" && <Basics edit={edit} timezones={info.timezones} />}
        {tab === "design" && <Design edit={edit} fonts={info.fonts} />}
        {tab === "photos" && <Photos edit={edit} />}
        {tab === "sections" && <Sections edit={edit} show={show} />}
        {tab === "guests" && <Guests slug={info.slug} onPay={info.trial ? () => { setTab("payment"); setPreviewOpen(false); } : undefined} />}
        {tab === "settings" && <Settings info={info} hasPassword={user.hasPassword} onChange={(next) => setInfo({ ...info, ...next })} />}
        {tab === "payment" && !user.isOwner && <Payment trial={info.trial} paid={info.paid} onPaid={() => setInfo({ ...info, trial: null, paid: true })} />}
        {tab === "pricing" && user.isOwner && <PricingSettings />}
        {tab === "couples" && user.isOwner && <Couples />}
      </main>
      <aside className="d-preview" aria-label="Live preview">
        <iframe ref={frame} src={`/${info.slug}?preview=1`} title="Preview of your invitation" />
      </aside>
      {!wide && (
        <button type="button" className="d-button primary d-preview-toggle" onClick={() => setPreviewOpen((v) => !v)}>
          {previewOpen ? <><X size={16} /> Back to editing</> : <><Eye size={16} /> Preview</>}
        </button>
      )}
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
  return <>
    <section className="d-card">
      <h3>Your names</h3>
      <div className="d-pair">
        <TextField label="First name" value={c.names.first} maxLength={60} onChange={(v) => set("names.first", v)} />
        <TextField label="Partner's name" value={c.names.second} maxLength={60} onChange={(v) => set("names.second", v)} />
      </div>
      <TextField label="Hashtag" value={c.hashtag} onChange={(v) => set("hashtag", v)} hint="Leave it blank to hide it." />
    </section>
    <section className="d-card">
      <h3>Date and time</h3>
      <TextField label="Ceremony starts" type="datetime-local" value={c.date.local} onChange={(v) => set("date.local", v.slice(0, 16))}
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
      <Toggle label="Ceremony and reception are in the same place" checked={sameVenue}
        onChange={(on) => set("venue", { ...c.venue, reception: on ? c.venue.ceremony : "Reception venue" })} />
      <TextField label={sameVenue ? "Venue name" : "Ceremony venue"} value={c.venue.ceremony}
        onChange={(v) => set("venue", { ...c.venue, ceremony: v, reception: sameVenue ? v : c.venue.reception, name: sameVenue || c.venue.name === c.venue.ceremony ? v : c.venue.name })} />
      {!sameVenue && <TextField label="Reception venue" value={c.venue.reception} onChange={(v) => set("venue.reception", v)} />}
      {!sameVenue && <TextField label="Place shown on the map" value={c.venue.name} onChange={(v) => set("venue.name", v)} />}
      <TextField label="Address" value={c.venue.address} onChange={(v) => set("venue.address", v)} hint="Adds the map and the directions button." />
      <TextField label="Dress code" value={c.dressCode} onChange={(v) => set("dressCode", v)} />
    </section>
  </>;
}

function Design({ edit, fonts }: { edit: Edit; fonts: Fonts }) {
  const { content: c, set } = edit;
  const t = c.theme;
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
        {LOOKS.map((l) => {
          const { colors } = PALETTES.find((p) => p.name === l.palette)!;
          return (
            <button key={l.name} type="button" style={{ background: colors.background, color: colors.text }}
              onClick={() => { setBefore((b) => b ?? { theme: c.theme, style: c.style }); apply({ theme: { ...colors, ...l.fonts }, style: { ...starter.style, ...l.style } }); }}>
              <strong style={{ color: colors.accentLight, fontFamily: `'${l.fonts.script}', cursive` }}>{monogramText({ ...c, monogram: "" })}</strong><small>{l.name}</small>
            </button>
          );
        })}
      </div>
      {before && <button type="button" className="d-button" onClick={() => { apply(before); setBefore(null); }}><Undo2 size={15} /> Go back to my design</button>}
    </section>
    <section className="d-card">
      <h3>Ready-made palettes</h3>
      <div className="d-palettes">
        {PALETTES.map((p) => (
          <button key={p.name} type="button" aria-pressed={Object.entries(p.colors).every(([k, v]) => t[k as keyof typeof t] === v)} onClick={() => set("theme", { ...t, ...p.colors })}>
            <span aria-hidden="true">{[p.colors.background, p.colors.accent, p.colors.accentLight, p.colors.paper].map((hex, i) => <i key={i} style={{ background: hex }} />)}</span>{p.name}
          </button>
        ))}
      </div>
    </section>
    <section className="d-card">
      <h3>Your own colors</h3>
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
    </section>
    <section className="d-card">
      <h3>Fonts</h3>
      <SelectField label="Titles" value={t.serif} options={fonts.serif} style={family} onChange={(v) => set("theme.serif", v)} />
      <SelectField label="Small text" value={t.sans} options={fonts.sans} style={family} onChange={(v) => set("theme.sans", v)} />
      <SelectField label="Handwriting" value={t.script} options={fonts.script} style={family} onChange={(v) => set("theme.script", v)} />
    </section>
    <section className="d-card">
      <h3>Logo</h3>
      {c.logo
        ? <div className="d-logo"><img src={c.logo} alt="Your logo" /><button type="button" className="d-button" onClick={() => set("logo", "")}><Trash2 size={15} /> Use our initials instead</button></div>
        : <TextField label="Initials" value={c.monogram} maxLength={12} placeholder={monogramText({ ...c, monogram: "" })} onChange={(v) => set("monogram", v)} hint="Your logo is made from these, in your accent color." />}
      {!c.logo && <><StyleField name="frame" edit={edit} /><StyleField name="letters" edit={edit} /></>}
      <UploadButton kind="logo" label={c.logo ? "Replace logo" : "Upload your own logo"} onDone={(f) => set("logo", f.src)} />
      <p className="d-hint">A PNG with a transparent background looks best.</p>
    </section>
    <section className="d-card">
      <h3>Text style</h3>
      <StyleField name="names" edit={edit} />
      <StyleField name="size" edit={edit} />
      <StyleField name="align" edit={edit} />
    </section>
    <section className="d-card">
      <h3>Photos</h3>
      <StyleField name="look" edit={edit} />
      <StyleField name="shade" edit={edit} />
      <StyleField name="gallery" edit={edit} />
    </section>
    <section className="d-card">
      <h3>Shapes</h3>
      <StyleField name="corners" edit={edit} />
      <StyleField name="cards" edit={edit} />
      <StyleField name="paper" edit={edit} />
      <StyleField name="countdown" edit={edit} />
    </section>
    <section className="d-card">
      <h3>Effects</h3>
      <StyleField name="falling" edit={edit} />
      <StyleField name="motion" edit={edit} hint="Open your invitation link to see this one. The preview shows everything at once." />
      <Toggle label="Opening screen" hint="Guests tap a button to open the invitation" checked={c.effects.gate} onChange={(v) => set("effects.gate", v)} />
      <Toggle label="Floating gold dust" checked={c.effects.dust} onChange={(v) => set("effects.dust", v)} />
      <Toggle label="Move with the phone or mouse" checked={c.effects.tilt} onChange={(v) => set("effects.tilt", v)} />
    </section>
  </>;
}

function Photos({ edit }: { edit: Edit }) {
  const { content: c, set } = edit;
  const list = useRef(c.photos);
  list.current = c.photos;
  const save = (photos: ContentPhoto[]) => { list.current = photos; set("photos", photos); };
  const change = (i: number, next: Partial<ContentPhoto>) => save(c.photos.map((p, j) => (j === i ? { ...p, ...next } : p)));
  const starters = c.photos.some((p) => p.src.startsWith("/images/starter/"));
  return <>
    <section className="d-card">
      <h3>Photos</h3>
      <p className="d-hint">Tap a photo where your faces are, so phones never crop you out. Up to 40 photos; 6 to 12 look best.</p>
      <UploadButton kind="photo" label="Add photos" multiple onDone={(f) => {
        // The first real photo replaces the sample couple.
        const keep = list.current.filter((p) => !p.src.startsWith("/images/starter/"));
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
    <section className="d-card">
      <h3>Music</h3>
      {c.media.music ? <><audio controls src={c.media.music} /><button type="button" className="d-button" onClick={() => set("media.music", "")}><Trash2 size={15} /> Remove song</button></>
        : <p className="d-hint">Plays when a guest taps the opening button. MP3, up to 20 MB.</p>}
      <UploadButton kind="music" label={c.media.music ? "Replace song" : "Add a song"} onDone={(f) => set("media.music", f.src)} />
    </section>
    <section className="d-card">
      <h3>Link preview</h3>
      <p className="d-hint">What people see when you send your link on Messenger or Facebook.</p>
      <TextField label="Title" value={c.text.shareTitle} placeholder={`${c.names.first} & ${c.names.second} | Our Wedding`} onChange={(v) => set("text.shareTitle", v)} />
      <TextField label="Description" area value={c.text.shareDescription} placeholder="You're invited to celebrate with us" maxLength={300} onChange={(v) => set("text.shareDescription", v)} />
      {c.media.shareImage && <div className="d-logo"><img src={c.media.shareImage} alt="Link preview" /><button type="button" className="d-button" onClick={() => set("media.shareImage", "")}><Trash2 size={15} /> Use my first photo</button></div>}
      <UploadButton kind="photo" label="Choose a picture" onDone={(f) => set("media.shareImage", f.src)} />
    </section>
    <section className="d-card">
      <h3>360° panorama (optional)</h3>
      <p className="d-hint">A 2:1 photo from a drone or 360 camera. It surrounds your photo gallery.</p>
      {c.media.panorama && <div className="d-logo"><img src={c.media.panorama} alt="Panorama" /><button type="button" className="d-button" onClick={() => set("media.panorama", "")}><Trash2 size={15} /> Remove</button></div>}
      <UploadButton kind="photo" label="Upload panorama" onDone={(f) => set("media.panorama", f.src)} />
    </section>
  </>;
}

function Sections({ edit, show }: { edit: Edit; show: (id: string) => void }) {
  const { content: c, set } = edit;
  const [open, setOpen] = useState("");
  const toggle = (id: string) => { setOpen(open === id ? "" : id); if (open !== id) show(id); };
  const head = (g: Group) => (
    <button type="button" className="d-section-name" aria-expanded={open === g.id} onClick={() => toggle(g.id)}><ChevronDown size={18} /><span>{g.name}<small>{g.about}</small></span></button>
  );
  const body = (g: Group) => open === g.id && (
    <div className="d-section-body">
      <Fields specs={g.fields.slice(0, g.main ?? g.fields.length)} edit={edit} />
      {g.id === "rsvp" && <>
        <Toggle label="Anyone with the link can reply" hint="Off: only guests with a personal link can reply" checked={c.rsvp.allowOpen} onChange={(v) => set("rsvp.allowOpen", v)} />
        <NumberField label="Most guests per reply (without a personal link)" value={c.rsvp.openMaxGuests} min={1} max={20} onChange={(v) => set("rsvp.openMaxGuests", v)} />
      </>}
      {g.lists?.map((l) => <ListEditor key={l.path} spec={l} edit={edit} />)}
      {g.main !== undefined && g.fields.length > g.main && (
        <details className="d-more">
          <summary>More wording <small>labels, buttons and rarely seen messages</small></summary>
          <Fields specs={g.fields.slice(g.main)} edit={edit} />
        </details>
      )}
    </div>
  );
  return <>
    <p className="d-hint">Open a section to change its words; the preview jumps to it. Use the arrows to reorder, and the switch to hide one.</p>
    <div className="d-section">{<div className="d-section-head">{head(OPENING)}</div>}{body(OPENING)}</div>
    {c.sections.map((s, i) => {
      const g = SECTION_GROUPS[s.id as SectionId];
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

function Settings({ info, hasPassword, onChange }: { info: WeddingData; hasPassword: boolean; onChange: (next: Partial<WeddingData>) => void }) {
  const [slug, setSlug] = useState(info.slug);
  const [note, setNote] = useState({ ok: true, text: "" });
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
      <form onSubmit={(e) => {
        e.preventDefault();
        if (slug !== info.slug && window.confirm("Links you already sent will stop working. Change the address?")) update({ slug }, "Address changed. Send your guests the new link.");
      }}>
        <TextField label={`${window.location.host}/`} value={slug} maxLength={80} onChange={(v) => setSlug(v.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, ""))} hint="Small letters, numbers and dashes. Change it before you send your invitations." />
        <button className="d-button" disabled={slug === info.slug}>Change address</button>
      </form>
      <Toggle label="Guests can open the invitation" hint="Off: only you can see it" checked={info.published} onChange={(published) => update({ published }, published ? "Your invitation is online." : "Your invitation is hidden from guests.")} />
      {note.text && <p className={note.ok ? "d-notice" : "d-error"} role="status">{note.text}</p>}
    </section>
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

type Couple = { id: number; slug: string; names: string; email: string; date: string; replies: number; published: boolean; suspended: boolean; isSample: boolean; plan: string; createdAt: string; phone: string; address: string; paid: boolean; trial: Trial | null };
function Couples() {
  const [list, setList] = useState<Couple[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api<{ weddings: Couple[] }>("owner/weddings").then((r) => (r.ok ? setList(r.data.weddings) : setError(r.message))), []);
  useEffect(() => { load(); }, [load]);
  async function suspend(c: Couple) {
    if (!c.suspended && !window.confirm(`Switch off ${c.slug}? Guests will not be able to open it. Nothing is deleted.`)) return;
    const res = await api(`owner/weddings/${c.id}`, "PUT", { suspended: !c.suspended });
    setError(res.message);
    load();
  }
  async function markPaid(c: Couple) {
    if (!window.confirm(`Mark ${c.slug} as paid? Use this when they paid you another way. It opens the whole invitation.`)) return;
    const res = await api(`owner/weddings/${c.id}/paid`, "POST");
    setError(res.message);
    load();
  }
  return (
    <section className="d-card">
      {error && <p className="d-error" role="alert">{error}</p>}
      {list === null ? <p className="d-hint">Loading…</p> : (
        <ul className="d-rows">
          {list.map((c) => (
            <li key={c.id}>
              <div>
                <strong><a href={`/${c.slug}`} target="_blank" rel="noopener">/{c.slug}</a></strong>
                <small>{c.names} · {c.email}</small>
                {(c.phone || c.address) && <small>{[c.phone, c.address].filter(Boolean).join(" · ")}</small>}
                {!c.isSample && <small>{c.paid ? "Paid" : c.trial ? `Not paid${c.trial.endsAt ? `: will be deleted ${deleteDate(c.trial.endsAt)}` : ""}` : "Free"}</small>}
                <small>{c.date ? `Wedding ${c.date.slice(0, 10)}` : "No date yet"} · {c.replies} {c.replies === 1 ? "reply" : "replies"} · {c.suspended ? "Switched off" : c.published ? "Online" : "Hidden by the couple"}</small>
              </div>
              {c.trial && <button type="button" className="d-button" onClick={() => markPaid(c)}><BadgeCheck size={15} /> Mark as paid</button>}
              {c.isSample ? <span className="d-hint">Home page sample</span> : <button type="button" className="d-button" onClick={() => suspend(c)}>{c.suspended ? "Switch on" : "Switch off"}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
