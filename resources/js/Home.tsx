import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown, CalendarDays, LayoutGrid, CalendarPlus, Check, Church, Copy, Heart, MailOpen, MapPin,
  Shirt, Sparkles, Volume2, VolumeX, Wine,
} from "lucide-react";
import { backdropPhotos, buildInvitation, galleryPhotos, InvitationProvider, mapPlace, useInvitation, type Content, type Invitation, type PageData, type SectionId } from "@/lib/content";
import { applyTheme } from "@/lib/theme";
import { eventHeading, eventOf, fullName } from "@/lib/events";
import { useEmblem } from "@/lib/emblem";
import { useSceneKit } from "@/scenes";
import type { SceneState } from "@/components/CinematicCanvas";
import SplitTitle from "@/components/SplitTitle";
import RsvpForm, { type InviteInfo } from "@/components/RsvpForm";
import { ColorMotif, Countdown, Facts, GiftGuide, GuestNotes, Heading, PeopleGroups, ProgramTimeline, Rich } from "@/components/Sections";
import InAppNotice, { chromeIntent, isInAppBrowser } from "@/components/InAppNotice";
import { TrialBar, UnpaidPopup } from "@/components/TrialNotice";
import CreatePill from "@/components/CreatePill";
import OfferBar, { offerBarShown } from "@/components/OfferBar";
import Falling from "@/components/Falling";
import Gallery from "@/components/Gallery";
import GalleryShow, { isGalleryShow } from "@/components/GalleryShow";
import PhotoWall from "@/components/PhotoWall";
const CinematicCanvas = lazy(() => import("@/components/CinematicCanvas"));
const Show3D = lazy(() => import("@/three/Show3D"));
const Gallery360 = lazy(() => import("@/components/Gallery360"));

/** How blocks arrive on screen. Fade and "none" also keep titles from tumbling in word by word. */
const ENTRANCES: Record<string, gsap.TweenVars> = {
  rise: { y: 40, filter: "blur(8px)" }, fade: {}, zoom: { scale: 0.88 }, slide: { x: -44 },
};

const clamp = (v: number, min = -1, max = 1) => Math.min(max, Math.max(min, v));

/** Opens the guest's calendar with the event filled in; returns a tip to show when this browser can't. */
function addToCalendar({ startsAt, slug, content, ...rest }: Invitation): string | null {
  if (startsAt === null) return null;
  const start = new Date(startsAt - content.date.arrivalMinutes * 60000);
  const end = new Date(start.getTime() + content.date.durationMinutes * 60000);
  const isApple = /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = isInAppBrowser();

  if (isApple) {
    // Messenger / Facebook / Instagram on iPhone can't open calendar files; Safari opens Apple Calendar's add screen.
    if (inApp) return "To add it to your calendar, open this invitation in Safari: tap the ··· menu, then Open in browser.";
    window.location.assign(`/${slug}/calendar.ics`);
    return null;
  }

  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: eventHeading(content, "calendar"),
    dates: `${stamp(start)}/${stamp(end)}`,
    details: `You're invited: ${window.location.origin}/${slug}`,
    location: mapPlace({ startsAt, slug, content, ...rest }),
    ctz: content.date.timezone,
  });
  const google = `https://calendar.google.com/calendar/render?${params.toString()}`;
  // Google won't let guests sign in inside an app's browser, so Android in-app browsers hand the link to Chrome.
  window.location.assign(inApp && /Android/i.test(navigator.userAgent) ? chromeIntent(google) : google);
  return null;
}

/** Reads the host's content from the page. Inside the dashboard it also follows unsaved edits as they are typed. */
export default function Home() {
  const [data, setData] = useState<PageData>(() => JSON.parse(document.getElementById("wedding-data")?.textContent ?? "null"));
  const preview = useMemo(() => window.parent !== window && new URLSearchParams(window.location.search).has("preview"), []);

  useEffect(() => {
    if (!preview) return;
    // Scenes and photos above the section may still be loading and push it down, so stay on it a moment, or until the host scrolls.
    let hold = 0;
    const release = () => cancelAnimationFrame(hold);
    const jump = (id: string) => {
      release();
      const until = performance.now() + 2500;
      const step = () => {
        const top = document.getElementById(id)?.getBoundingClientRect().top ?? 0;
        if (Math.abs(top) > 1) window.scrollTo({ top: top + window.scrollY, behavior: "instant" });
        if (performance.now() < until) hold = requestAnimationFrame(step);
      };
      step();
    };
    const byHand = ["wheel", "touchstart", "pointerdown", "keydown"];
    byHand.forEach((type) => window.addEventListener(type, release, { passive: true }));
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.type === "content") setData((d) => ({ ...d, content: e.data.content as Content }));
      if (e.data?.type === "show") jump(e.data.id);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "preview-ready" }, window.location.origin);
    return () => {
      release();
      byHand.forEach((type) => window.removeEventListener(type, release));
      window.removeEventListener("message", onMessage);
    };
  }, [preview]);

  const invitation = useMemo(() => buildInvitation(data, preview), [data, preview]);
  return <InvitationProvider value={invitation}><InvitationPage /></InvitationProvider>;
}

function InvitationPage() {
  const invitation = useInvitation();
  const { content, slug, sample, trial, offer, preview, dateText, timeText } = invitation;
  const { names, text: t, theme, media, effects, venue, style } = content;
  const couple = fullName(names);
  const NameTag = invitation.nameTag;
  const openedKey = `opened:${slug || content.event}`;

  const scene = useRef<SceneState>({ progress: 0, heroFade: 0, opened: false, openedAt: 0, pointer: { x: 0, y: 0 }, covered: false });
  const progressBar = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const autoOpen = useRef(false);
  const [ready, setReady] = useState(false);
  const [opened, setOpened] = useState(false);
  const [gateGone, setGateGone] = useState(false);
  const [tilt, setTilt] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [calendarTip, setCalendarTip] = useState<string | null>(null);
  const onReady = useCallback(() => setReady(true), []);

  const emblem = useEmblem(content);
  const kit = useSceneKit(style.scene); // undefined: the moving photos
  const backdrop = useMemo(() => backdropPhotos(content.photos, content.event), [content.photos, content.event]);
  const gallery = useMemo(() => galleryPhotos(content.photos, couple, style.gallery === "ring" ? 6 : 0), [content.photos, couple, style.gallery]);
  const sections = content.sections.filter((s) => s.on && (s.id !== "gallery" || gallery.length > 0)
    && (s.id !== "story" || content.chapters.length > 0) && (s.id !== "people" || content.people.length > 0) && (s.id !== "facts" || content.facts.length > 0)) as { id: SectionId; on: boolean }[];
  const layoutKey = sections.map((s) => s.id).join() + content.chapters.length + style.gallery + style.scene + Boolean(kit);
  const hasPersonalLink = useMemo(() => new URLSearchParams(window.location.search).has("invite"), []);
  const [showOffer, setShowOffer] = useState(() => sample && !preview && !hasPersonalLink && offerBarShown());

  useLayoutEffect(() => applyTheme(theme, backdrop[0].src), [theme, backdrop]);
  useEffect(() => { if (preview) ScrollTrigger.refresh(); }, [preview, layoutKey]);

  // A personal link (/<slug>?invite=CODE) fills in the guest's name and seats.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("invite");
    if (!code || !slug) return;
    fetch(`/api/w/${slug}/invite?code=${encodeURIComponent(code)}`).then((r) => (r.ok ? r.json() : null)).then((data) => data && setInvite(data)).catch(() => {});
  }, [slug]);

  // Guests coming back (same tab session) or following a link to a section skip the opening gate.
  useEffect(() => {
    try { autoOpen.current = sessionStorage.getItem(openedKey) === "1"; } catch {}
    if (preview || !effects.gate || document.getElementById(window.location.hash.slice(1) || "-")) autoOpen.current = true;
  }, []);
  useEffect(() => { if (kit) setReady(true); }, [kit]);
  useEffect(() => {
    if (ready && autoOpen.current) openInvitation(true);
  }, [ready]);

  // Scroll → progress bar and the 3D scene.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      // The invitation's own height: a sample has more of the page under it (views/about.blade.php).
      const max = Math.max(document.getElementById("app")!.offsetHeight - window.innerHeight, 1);
      const y = window.scrollY;
      scene.current.progress = clamp(y / max, 0, 1);
      scene.current.heroFade = clamp(y / (window.innerHeight * 0.85), 0, 1);
      if (progressBar.current) progressBar.current.style.transform = `scaleX(${scene.current.progress})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Mouse parallax on desktop; device tilt on phones once the guest opens the invitation.
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      scene.current.pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      scene.current.pointer.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    if (!effects.tilt) { scene.current.pointer.x = scene.current.pointer.y = 0; return; }
    window.addEventListener("pointermove", onPointer, { passive: true });
    if (!tilt) return () => window.removeEventListener("pointermove", onPointer);
    let baseBeta: number | null = null;
    let baseGamma: number | null = null;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      // The pose the phone is held in when the invitation opens is "centre"; slowly re-centre after that.
      baseBeta ??= e.beta;
      baseGamma ??= e.gamma;
      baseBeta += (e.beta - baseBeta) * 0.01;
      baseGamma += (e.gamma - baseGamma) * 0.01;
      scene.current.pointer.x = clamp((e.gamma - baseGamma) / 20);
      scene.current.pointer.y = clamp((baseBeta - e.beta) / 20);
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => { window.removeEventListener("pointermove", onPointer); window.removeEventListener("deviceorientation", onOrient); };
  }, [tilt, effects.tilt]);

  // Lock scrolling behind the opening gate.
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    document.documentElement.classList.toggle("is-locked", !opened);
    document.getElementById("about")?.toggleAttribute("inert", !opened); // or the Tab key would scroll past the gate
    return () => document.documentElement.classList.remove("is-locked");
  }, [opened]);

  // Scroll-linked reveals. The dashboard preview shows everything at once, so an edit is never hidden mid-animation.
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    if (preview || style.motion === "none") return;
    const entrance = ENTRANCES[style.motion] ?? ENTRANCES.rise;
    const ctx = gsap.context(() => {
      gsap.set(".hero-reveal", { autoAlpha: 0, y: 28, filter: "blur(10px)" });
      gsap.utils.toArray<HTMLElement>(".reveal").forEach((el) => {
        gsap.from(el, { autoAlpha: 0, ...entrance, duration: 1.4, ease: "expo.out",
          scrollTrigger: { trigger: el, start: "top 90%", once: true } });
      });
      gsap.utils.toArray<HTMLElement>(".split").forEach((el) => {
        gsap.from(el.querySelectorAll(".split-inner"), { ...(style.motion === "rise" ? { yPercent: 118, rotate: 5 } : { autoAlpha: 0, ...entrance }), duration: 1.4, ease: "expo.out", stagger: 0.07,
          scrollTrigger: { trigger: el, start: "top 88%", once: true } });
      });
      gsap.utils.toArray<HTMLElement>(".chapter-num").forEach((el) => {
        gsap.fromTo(el, { yPercent: 35 }, { yPercent: -35, ease: "none",
          scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: 1 } });
      });
      gsap.utils.toArray<HTMLElement>(".timeline").forEach((el) => {
        gsap.fromTo(el.querySelector(".timeline-progress"), { scaleY: 0 }, { scaleY: 1, ease: "none",
          scrollTrigger: { trigger: el, start: "top 65%", end: "bottom 65%", scrub: 0.6 } });
      });
      gsap.utils.toArray<HTMLElement>(".stagger").forEach((group) => {
        if (!group.children.length) return;
        gsap.from(group.children, { autoAlpha: 0, ...(style.motion === "rise" ? { y: 26 } : entrance), duration: 1.1, ease: "expo.out", stagger: 0.06,
          scrollTrigger: { trigger: group, start: "top 88%", once: true } });
      });
    });
    return () => ctx.revert();
  }, [preview, style.motion, kit]);

  useEffect(() => {
    if (!opened) return;
    if (!preview && style.motion !== "none") gsap.to(".hero-reveal", { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 1.6, ease: "expo.out", stagger: 0.08, delay: 0.75 });
    ScrollTrigger.refresh();
    const target = document.getElementById(window.location.hash.slice(1) || "-");
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
    const timer = window.setTimeout(() => setGateGone(true), 1400);
    return () => window.clearTimeout(timer);
  }, [opened]);

  // 3D card tilt that follows the same mouse / gyro input as the WebGL scene.
  useEffect(() => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-tilt]"));
    const visible = new Set<HTMLElement>();
    let dirty = true;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) visible.add(e.target as HTMLElement); else visible.delete(e.target as HTMLElement);
      dirty = true;
    }));
    cards.forEach((c) => io.observe(c));
    const m = { x: 0, y: 0 };
    let raf = 0;
    const loop = () => {
      const dx = scene.current.pointer.x - m.x;
      const dy = scene.current.pointer.y - m.y;
      // Write transforms straight onto the card and its glare (a CSS variable on the card would restyle every
      // child each frame), and only while the tilt is still settling.
      if (dirty || Math.abs(dx) > 0.0005 || Math.abs(dy) > 0.0005) {
        dirty = false;
        m.x += dx * 0.08;
        m.y += dy * 0.08;
        visible.forEach((c) => {
          c.style.transform = `rotateX(${(m.y * 5).toFixed(2)}deg) rotateY(${(m.x * 7).toFixed(2)}deg)`;
          const glare = c.querySelector<HTMLElement>(".invite-glare");
          if (glare) glare.style.transform = `translate(${(m.x * 22.5).toFixed(2)}%, ${(-5 - m.y * 20).toFixed(2)}%)`;
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [layoutKey]);

  // The foil shimmer repaints its text every frame, so it only runs while that text is on screen.
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle("in-view", e.isIntersecting)));
    document.querySelectorAll(".foil, .foil-dark").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [layoutKey]);

  /** `auto`: opened without a tap (returning guest), so skip what browsers only allow from a tap. */
  function openInvitation(auto = false) {
    // iOS only grants motion sensors from inside a tap, so ask first.
    const DOE = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : undefined) as unknown as
      { requestPermission?: () => Promise<"granted" | "denied"> } | undefined;
    if (effects.tilt && DOE?.requestPermission) { if (!auto) DOE.requestPermission().then((r) => r === "granted" && setTilt(true)).catch(() => {}); }
    else if (DOE) setTilt(true);
    if (audio.current && !auto) audio.current.play().then(() => setPlaying(true)).catch(() => {});
    if (!preview) { try { sessionStorage.setItem(openedKey, "1"); } catch {} }
    window.scrollTo(0, 0);
    scene.current.opened = true;
    scene.current.openedAt = performance.now();
    setOpened(true);
  }

  function toggleMusic() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().then(() => setPlaying(true)).catch(() => {});
    else { el.pause(); setPlaying(false); }
  }

  function copyHashtag() {
    navigator.clipboard?.writeText(content.hashtag).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  const lines = (title: string) => title.split("\n");
  const sameVenue = venue.ceremony === venue.reception || !venue.reception || !venue.ceremony;
  const mainVenue = venue.ceremony || venue.reception || venue.name;

  const render: Record<SectionId, () => ReactNode> = {
    story: () => kit ? <kit.Story key="story" emblem={emblem} /> : (
      <div id="story" key="story">
        {content.chapters.map((c, i) => (
          <section key={i} className={`panel poetry-panel ${i % 2 ? "scene-two" : ""}`}>
            <span className="chapter-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
            <div className={`poetry-content ${i % 2 ? "align-right" : "align-left"}`}>
              {c.eyebrow && <p className="eyebrow reveal">{c.eyebrow}</p>}
              {c.title && <SplitTitle className="display-title" lines={lines(c.title)} />}
              <div className="fine-line reveal" />
              {c.body && <p className="scene-description reveal"><Rich text={c.body} accent={(w) => <i>{w}</i>} /></p>}
            </div>
          </section>
        ))}
      </div>
    ),
    promise: () => (
      <section key="promise" className="panel promise-panel" id="promise">
        <div className="center-message">
          <p className="eyebrow reveal">{t.promiseEyebrow}</p>
          <h2 className="calligraphic reveal"><Rich text={t.promiseTitle} accent={(w) => <span className="foil">{w}</span>} /></h2>
          <p className="little-heart reveal"><Heart size={18} strokeWidth={1.2} /></p>
        </div>
      </section>
    ),
    details: () => (
      <section key="details" className="panel details-panel" id="details">
        <div className="reveal invite-wrap">
          <article className="invite-paper" data-tilt>
            <span className="invite-glare" aria-hidden="true" />
            {emblem && <img className="invite-seal" src={emblem} alt="" aria-hidden="true" />}
            <p className="eyebrow dark">{t.detailsEyebrow}</p>
            <h2 className="invite-title">{t.detailsTitle}</h2>
            <p className="invite-names foil-dark">{names.first}{names.second && <> <span>&</span> {names.second}</>}</p>
            <div className="paper-divider" aria-hidden="true"><span />✦<span /></div>
            <dl className="details-list stagger">
              <div className="details-item"><CalendarDays size={20} strokeWidth={1.3} /><div><dt>{t.detailsWhen}</dt><dd>{dateText}<small>{timeText}</small></dd></div></div>
              {sameVenue ? (
                <div className="details-item"><MapPin size={20} strokeWidth={1.3} /><div><dt>{t.detailsVenue}</dt><dd>{mainVenue || t.detailsTba}<small>{venue.address}</small></dd></div></div>
              ) : <>
                <div className="details-item"><Church size={20} strokeWidth={1.3} /><div><dt>{t.detailsCeremony}</dt><dd>{venue.ceremony}</dd></div></div>
                <div className="details-item"><Wine size={20} strokeWidth={1.3} /><div><dt>{t.detailsReception}</dt><dd>{venue.reception}</dd></div></div>
                {venue.address && <div className="details-item"><MapPin size={20} strokeWidth={1.3} /><div><dt>{t.detailsAddress}</dt><dd>{venue.name}<small>{venue.address}</small></dd></div></div>}
              </>}
              {content.dressCode && <div className="details-item"><Shirt size={20} strokeWidth={1.3} /><div><dt>{t.detailsAttire}</dt><dd>{content.dressCode}</dd></div></div>}
            </dl>
            {(venue.address || invitation.startsAt !== null) && (
              <div className="invite-actions">
                {venue.address && <a className="outline-button" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapPlace(invitation))}`}><MapPin size={16} /> {t.detailsDirections}</a>}
                {invitation.startsAt !== null && slug && <button type="button" className="outline-button" onClick={() => setCalendarTip(preview ? `This is a preview. Guests will get your ${eventOf(content.event).noun} in their calendar.` : addToCalendar(invitation))}><CalendarPlus size={16} /> {t.detailsCalendar}</button>}
              </div>
            )}
            {calendarTip && <p className="calendar-tip" role="status">{calendarTip}</p>}
            <p className="paper-end">{t.detailsEnd}</p>
          </article>
        </div>
      </section>
    ),
    countdown: () => (
      <section key="countdown" className="panel countdown-panel" id="countdown">
        <p className="eyebrow reveal">{t.countdownEyebrow}</p>
        <SplitTitle className="display-title centered" lines={lines(t.countdownTitle)} />
        <div className="reveal"><Countdown /></div>
        <p className="countdown-foot reveal"><span className="countdown-date">{[dateText, timeText].filter(Boolean).join(" · ")}</span>{t.countdownFoot}</p>
      </section>
    ),
    program: () => <section key="program" className="panel guide-panel" id="program"><Heading eyebrow={t.programEyebrow} title={t.programTitle} />{kit ? <kit.Program /> : <ProgramTimeline />}</section>,
    motif: () => <section key="motif" className="panel guide-panel" id="motif"><Heading eyebrow={t.motifEyebrow} title={t.motifTitle} /><ColorMotif /></section>,
    people: () => <section key="people" className="panel guide-panel" id="people"><Heading eyebrow={t.peopleEyebrow} title={t.peopleTitle} /><PeopleGroups /></section>,
    facts: () => <section key="facts" className="panel guide-panel" id="facts"><Heading eyebrow={t.factsEyebrow} title={t.factsTitle} />{kit ? <kit.Facts /> : <Facts />}</section>,
    gallery: () => (
      <section key="gallery" className="panel gallery-panel" id="gallery">
        <div className="gallery-heading">
          <p className="eyebrow reveal">{t.galleryEyebrow}</p>
          <SplitTitle className="display-title" lines={lines(t.galleryTitle)} />
        </div>
        {style.gallery === "grid" ? <PhotoWall photos={gallery} /> : style.gallery === "swipe" ? <Gallery key={gallery.length} photos={gallery} />
          : isGalleryShow(style.gallery) ? <GalleryShow key={style.gallery} kind={style.gallery} photos={gallery} />
          : <Suspense fallback={<div className="g360" />}><Gallery360 photos={gallery} state={scene} panoramaSrc={media.panorama || undefined} /></Suspense>}
      </section>
    ),
    gifts: () => <section key="gifts" className="panel guide-panel" id="gifts"><Heading eyebrow={t.giftsEyebrow} title={t.giftsTitle} /><GiftGuide /></section>,
    notes: () => <section key="notes" className="panel guide-panel" id="notes"><Heading eyebrow={t.notesEyebrow} title={t.notesTitle} /><GuestNotes /></section>,
    rsvp: () => (
      <section key="rsvp" className="panel rsvp-panel" id="rsvp">
        <div className="reveal rsvp-wrap">
          <div className="rsvp-card">
            <p className="eyebrow dark">{t.rsvpEyebrow}</p>
            <h2 className="rsvp-title"><Rich text={t.rsvpTitle} accent={(w) => <i>{w}</i>} /></h2>
            <p className="rsvp-intro">{t.rsvpIntro}</p>
            <div className="rsvp-rule" />
            <RsvpForm key={invite?.code ?? "open"} invite={invite} />
            {t.rsvpDeadline && <p className="rsvp-deadline">{t.rsvpDeadline}</p>}
          </div>
        </div>
      </section>
    ),
  };

  return <main className={`wedding-site ${opened ? "is-open" : "is-gated"} ${trial ? "on-trial" : ""} ${trial || showOffer ? "has-top-bar" : ""} ${couple.length > 14 && !names.second ? "long-name" : ""}`} data-event={content.event} {...Object.fromEntries(Object.entries(style).map(([name, value]) => [`data-${name}`, value]))}>
    {kit ? <kit.World /> : <div className="cinema-photo-fallback" aria-hidden="true" />}
    {emblem && kit === undefined && <Suspense fallback={null}><CinematicCanvas state={scene} photos={backdrop} emblem={emblem} theme={theme} style={style} dust={effects.dust} onReady={onReady} /></Suspense>}
    {kit && style.three !== "none" && <Suspense fallback={null}><Show3D kind={style.three} theme={theme} title={couple} state={scene} /></Suspense>}
      {style.falling !== "none" && <Falling kind={style.falling} theme={theme} />}
    <div className="page-progress" aria-hidden="true"><div ref={progressBar} /></div>
    {media.music && <audio ref={audio} src={media.music} loop preload="none" />}

    {trial && <TrialBar trial={trial} slug={slug} />}
    {trial && !preview && <UnpaidPopup trial={trial} opened={opened} sectionIds={sections.map((s) => s.id)} couple={couple} slug={slug} />}
    {!opened && !preview && <InAppNotice />}
    {showOffer && <OfferBar offer={offer} event={content.event} onClose={() => setShowOffer(false)} />}
    {sample && !preview && !hasPersonalLink && <CreatePill opened={opened} event={content.event} offer={offer} />}
    {sample && !preview && !hasPersonalLink && <a className="round-button all-events" href="/#events" aria-label="See every kind of event" title="All events"><LayoutGrid size={18} /></a>}

    {!gateGone && !preview && (
      <div className="intro-gate" aria-hidden={opened}>
        <div className="gate-inner">
          {invite && <p className="gate-guest">{t.gateGreeting} {invite.name},</p>}
          <p className="eyebrow">{t.gateEyebrow}</p>
          <div className="gate-medallion" data-medallion="gate">
            {emblem && <img className="medallion-fallback" src={emblem} alt="" />}
            <span className="medallion-halo" aria-hidden="true" />
          </div>
          <p className="gate-names">{names.first}{names.second && <> <em>&</em> {names.second}</>}</p>
          <p className="gate-sub">{t.gateSub}</p>
          <button type="button" className="gold-button gate-button" onClick={() => openInvitation()} disabled={!ready || opened}>
            {ready ? <><MailOpen size={18} strokeWidth={1.5} /> <span>{t.gateButton}</span></> : <span className="loading-dots">{t.gateLoading}</span>}
          </button>
          {t.gateHint && <p className="gate-hint"><Sparkles size={13} strokeWidth={1.5} /> {t.gateHint}</p>}
        </div>
      </div>
    )}

    <div className="site-content">
      {media.music && (
        <button type="button" className="round-button sound-toggle" onClick={toggleMusic} aria-label={playing ? "Mute music" : "Play music"} aria-pressed={playing}>
          {playing ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      )}

      <section className="panel hero-panel" id="home" aria-label="Introduction">
        {kit ? <kit.Hero emblem={emblem} /> : <div className="hero-content">
          <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
          <div className="monogram-holder" data-medallion="hero">
            <span className="medallion-halo hero-halo" aria-hidden="true" />
            <span className="emblem-tilt">
              {emblem && <img className="medallion-fallback" src={emblem} alt={`Monogram of ${couple}`} data-tilt />}
            </span>
          </div>
          <p className="wedding-label hero-reveal">{t.heroLabel}</p>
          <NameTag className="hero-names hero-reveal"><span className="foil">{names.first}</span>{names.second && <> <em>&</em> <span className="foil">{names.second}</span></>}</NameTag>
          <div className="ornamental-line hero-reveal"><span /></div>
          <p className="hero-quote hero-reveal">{t.heroQuote}</p>
          <p className="date-chip glass hero-reveal"><CalendarDays size={14} strokeWidth={1.5} /> {dateText}</p>
        </div>}
        <a className="scroll-indicator hero-reveal" href={`#${sections[0]?.id ?? "closing"}`}><span>{t.heroScroll}</span><span className="scroll-line"><ArrowDown size={14} /></span></a>
      </section>

      {sections.map((s) => render[s.id]())}

      <section className="panel closing-panel" id="closing">
        {kit?.Finale && <kit.Finale />}
        <div className="closing-content">
          <p className="eyebrow reveal">{t.closingEyebrow}</p>
          <SplitTitle className="closing-forever" lines={lines(t.closingTitle)} />
          <p className="closing-names reveal">{names.first}{names.second && <> <span>&</span> {names.second}</>}</p>
          <div className="ornamental-line reveal"><span /></div>
          {content.hashtag && (
            <div className="reveal">
              <button type="button" className="closing-tag" onClick={copyHashtag} aria-label={`Copy hashtag ${content.hashtag}`}>
                {content.hashtag} {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <p className="closing-hint" role="status">{copied ? t.closingCopied : t.closingHint}</p>
            </div>
          )}
        </div>
      </section>

      <footer className="page-footer">
        <span>{t.footerLeft}</span>
        {t.footerCreditName && (
          <span>{t.footerCreditLabel}{t.footerCreditLabel && " · "}{t.footerCreditUrl
            ? <a className="footer-link" href={t.footerCreditUrl} target="_blank" rel="noopener noreferrer">{t.footerCreditName}</a> : t.footerCreditName}</span>
        )}
      </footer>
    </div>
  </main>;
}
