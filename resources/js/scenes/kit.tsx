import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { CalendarDays } from "lucide-react";
import { backdropPhotos, useInvitation, type Content, type ContentPhoto } from "@/lib/content";
import { fullName } from "@/lib/events";
import { Rich } from "@/components/Sections";
import "./kit.css";

/* ---------- Scroll → CSS ----------
   Everything drawn follows one number, --p (0 to 1), set on an element as it scrolls. The CSS works out the rest. */
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
type Follower = { measure: () => number; apply: (p: number) => void; shown: number };
const followers = new Set<Follower>();
let frame = 0;
let calm = false;
let stopListening: (() => void) | null = null;

function follow() {
  frame = 0;
  // Read every position first, then write, so the browser lays the page out once.
  const targets = [...followers].map((f) => [f, f.measure()] as const);
  let moving = false;
  targets.forEach(([f, target]) => {
    if (f.shown === target) return;
    const next = f.shown < 0 || calm || Math.abs(target - f.shown) < 0.0006 ? target : f.shown + (target - f.shown) * 0.17;
    f.shown = next;
    f.apply(next);
    if (next !== target) moving = true;
  });
  if (moving) wake();
}
function wake() { if (!frame) frame = requestAnimationFrame(follow); }

function listen() {
  calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const resized = new ResizeObserver(wake);
  resized.observe(document.body);
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", wake);
  return () => { resized.disconnect(); window.removeEventListener("scroll", wake); window.removeEventListener("resize", wake); };
}

/**
 * page: how far down the whole invitation. stage: how far through a tall section whose screen stays put.
 * pass: from entering at the bottom of the screen (0) to leaving at the top (1).
 */
export function useScroll(ref: RefObject<HTMLElement | null>, mode: "page" | "stage" | "pass", onMove?: (p: number) => void) {
  const move = useRef(onMove);
  move.current = onMove;
  useEffect(() => {
    const f: Follower = {
      shown: -1,
      measure: () => {
        const vh = window.innerHeight;
        if (mode === "page") return clamp01(window.scrollY / Math.max(document.getElementById("app")!.offsetHeight - vh, 1));
        const r = ref.current?.getBoundingClientRect();
        if (!r) return 0;
        return clamp01(mode === "stage" ? -r.top / Math.max(r.height - vh, 1) : (vh - r.top) / (vh + r.height));
      },
      apply: (p) => {
        ref.current?.style.setProperty("--p", p.toFixed(4));
        // The first screen's own progress, for things that leave as soon as people scroll.
        if (mode === "page") ref.current?.style.setProperty("--h", clamp01(window.scrollY / window.innerHeight).toFixed(4));
        move.current?.(p);
      },
    };
    followers.add(f);
    stopListening ??= listen();
    wake();
    return () => {
      followers.delete(f);
      if (!followers.size) { stopListening?.(); stopListening = null; }
    };
  }, [ref, mode]);
}

/** Inline CSS variables. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

export function Layer({ className, children, onMove }: { className: string; children: ReactNode; onMove?: (p: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useScroll(ref, "page", onMove);
  return <div ref={ref} className={`world ${className}`} aria-hidden="true">{children}</div>;
}

/** A section `screens` tall whose view stays on screen while --p runs from 0 to 1. */
export function Stage({ id, className, screens, children, onMove }: { id?: string; className: string; screens: number; children: ReactNode; onMove?: (p: number) => void }) {
  const ref = useRef<HTMLElement>(null);
  useScroll(ref, "stage", onMove);
  return <section ref={ref} id={id} className={`stage ${className}`} style={{ height: `${screens * 100}svh` }}><div className="stage-view">{children}</div></section>;
}

/** Sets --p on a plain block as it crosses the screen. */
export function Passing({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useScroll(ref, "pass");
  return <div ref={ref} className={className}>{children}</div>;
}

type Chapter = Content["chapters"][number];
export function ChapterText({ c }: { c: Chapter }) {
  return <>
    {c.eyebrow && <p className="eyebrow">{c.eyebrow}</p>}
    {c.title && <h2 className="say-title"><Rich text={c.title} accent={(w) => <i>{w}</i>} /></h2>}
    {c.body && <p className="say-body"><Rich text={c.body} accent={(w) => <i>{w}</i>} /></p>}
  </>;
}

/** The chapters in one spot, one after another as --q runs from 0 to 1. */
export function Beats({ children, className = "" }: { children: (c: Chapter, i: number) => ReactNode; className?: string }) {
  const { chapters } = useInvitation().content;
  return <div className={`beats ${className}`} style={vars({ "--n": chapters.length })}>{chapters.map((c, i) => <div key={i} className="beat" style={vars({ "--i": i })}>{children(c, i)}</div>)}</div>;
}

/** The host's photos, background photos first. Asking past the end starts over, so a scene never runs out. */
export function useShots() {
  const { content } = useInvitation();
  const first = backdropPhotos(content.photos, content.event);
  const all = [...new Set([...first, ...content.photos])];
  return (i: number) => all[i % all.length];
}

export function Shot({ photo, className = "", eager }: { photo: ContentPhoto; className?: string; eager?: boolean }) {
  return <img className={`shot ${className}`} src={photo.src} alt={photo.label} loading={eager ? "eager" : "lazy"} decoding="async" style={{ objectPosition: `${photo.x * 100}% ${photo.y * 100}%` }} />;
}

/* ---------- Pieces of a first screen ---------- */
export function useHero() {
  const invitation = useInvitation();
  const { names, text } = invitation.content;
  return { ...invitation, names, t: text, full: fullName(names) };
}
export function HeroNames() {
  const { names, full, nameTag: NameTag } = useHero();
  // The longest word decides how large the names can be before they leave the screen.
  return <NameTag className="hero-names hero-reveal" style={vars({ "--letters": Math.max(...full.split(/\s+/).map((w) => [...w].length)) })}><span className="foil">{names.first}</span>{names.second && <> <em>&</em> <span className="foil">{names.second}</span></>}</NameTag>;
}
export function HeroDate() {
  const { dateText } = useHero();
  return <p className="date-chip glass hero-reveal"><CalendarDays size={14} strokeWidth={1.5} /> {dateText}</p>;
}

export const Cloud = ({ className = "", style }: { className?: string; style?: CSSProperties }) => (
  <svg className={`cloud ${className}`} style={style} viewBox="0 0 200 110" aria-hidden="true">
    <path d="M38 104a32 32 0 0 1-5-63.6A46 46 0 0 1 120 28a36 36 0 0 1 50 26 26 26 0 0 1-4 50Z" />
  </svg>
);
