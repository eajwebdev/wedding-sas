import { useEffect, useRef, useState, type CSSProperties, type FC, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ChevronLeft, ChevronRight, Expand, Pause, Play } from "lucide-react";
import PhotoViewer, { type Photo } from "@/components/PhotoViewer";
import { useInvitation } from "@/lib/content";
import "../../css/galleries.css";

/**
 * The animated galleries (`style.gallery`), besides the 3D ring, the swipe cards and the photo wall, which have files of their own.
 * Each only draws; GalleryShow counts the steps, plays, pauses, swipes and opens photos. `at` never wraps, so wheels keep turning
 * the same way: `mod` finds the photo.
 */
type Stage = { photos: readonly Photo[]; at: number; near: boolean; open: (i: number) => void; jump: (at: number) => void };
/** `every`: milliseconds between steps. `steps`: how many there are before it starts over, when that isn't one per photo.
 *  `long`: draws every photo at once, so it starts with the first few and a button for the rest. */
type Kind = { View: FC<Stage>; every?: number; steps?: (photos: number) => number; arrows?: boolean; long?: boolean };
const FEW = 12;

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** How far item `i` of `n` is from the current one, the short way around. */
const away = (i: number, at: number, n: number) => { const d = mod(i - at, n); return d > n / 2 ? d - n : d; };
const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** Loads just before the gallery scrolls into view: moving and turned-away photos confuse the browser's own lazy loading. */
function Pic({ photo, near }: { photo: Photo; near: boolean }) {
  return near ? <img src={photo.src} alt={photo.alt} decoding="async" draggable={false} style={{ objectPosition: photo.focus }} /> : null;
}

function Fan({ photos, at, near, open, jump }: Stage) {
  const n = photos.length;
  return <>{photos.map((p, i) => {
    const d = away(i, at, n), far = Math.abs(d);
    return (
      <button key={i} type="button" className={`gx-card ${d === 0 ? "on" : ""} ${far > 3 ? "gone" : ""}`} style={vars({ "--d": d, zIndex: 20 - far })} tabIndex={d ? -1 : 0}
        aria-label={`View photo: ${p.alt}`} onClick={() => (d ? jump(at + d) : open(i))}><Pic photo={p} near={near && far <= 4} /></button>
    );
  })}</>;
}

/** Two strips running opposite ways. Each is drawn twice, so it can start over without a jump. */
function Film({ photos, near, open }: Stage) {
  const n = photos.length, all = photos.map((_, i) => i), half = Math.ceil(n / 2);
  const split = n >= 12;
  const rows = split ? [all.slice(0, half), all.slice(half)] : [all, all.map((i) => (i + half) % n)];
  return <>{rows.map((row, r) => {
    const run = Array.from({ length: Math.ceil(8 / row.length) }, () => row).flat();
    return (
      <div key={r} className="gx-strip" style={{ animationDuration: `${run.length * 5}s` }}>
        {[...run, ...run].map((i, k) => {
          const copy = (r > 0 && !split) || k >= row.length; // the same photo again, only to fill the strip
          return <button key={k} type="button" tabIndex={copy ? -1 : 0} aria-hidden={copy} aria-label={`View photo: ${photos[i].alt}`} onClick={() => open(i)}><Pic photo={photos[i]} near={near} /></button>;
        })}
      </div>
    );
  })}</>;
}

/** Eight cabins, whatever the number of photos: a cabin changes its photo while it passes the far side. */
const CABINS = 8;
function Wheel({ photos, at, near, open, jump }: Stage) {
  const n = photos.length, now = mod(at, n);
  return (
    <div className="gx-wheel-box" style={vars({ "--turn": `${(-at * 360) / CABINS}deg` })}>
      <i className="gx-legs" aria-hidden="true" />
      <div className="gx-rim">
        {Array.from({ length: CABINS }, (_, k) => {
          const d = away(k, at, CABINS), i = mod(at + d, n);
          return (
            <span key={k} className="gx-cabin" style={vars({ "--a": `${(k * 360) / CABINS}deg` })}>
              <button type="button" className={d === 0 ? "on" : ""} tabIndex={-1} aria-hidden="true" onClick={() => (d ? jump(at + d) : open(i))}><Pic photo={photos[i]} near={near} /></button>
            </span>
          );
        })}
      </div>
      <button type="button" className="gx-hub" aria-label={`View photo: ${photos[now].alt}`} onClick={() => open(now)}><span key={at}><Pic photo={photos[now]} near={near} /></span></button>
    </div>
  );
}

function Slides({ photos, at, near, open, jump }: Stage) {
  const n = photos.length, now = mod(at, n);
  const thumbs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = thumbs.current, el = row?.children[now] as HTMLElement | undefined;
    if (row && el) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [now]);
  return <>
    <button type="button" className="gx-screen" aria-label={`View photo: ${photos[now].alt}`} onClick={() => open(now)}>
      {photos.map((p, i) => <span key={i} className={i === now ? "on" : ""} style={vars({ "--way": i % 2 ? -1 : 1 })}><Pic photo={p} near={near && Math.abs(away(i, at, n)) <= 1} /></span>)}
    </button>
    {n > 1 && <div className="gx-thumbs" ref={thumbs}>{photos.map((p, i) => (
      <button key={i} type="button" aria-label={`Show photo ${i + 1}`} aria-current={i === now} onClick={() => jump(at + away(i, at, n))}><Pic photo={p} near={near} /></button>
    ))}</div>}
  </>;
}

/** Leaf j has photo 2j on its front and 2j+1 on its back. After the last leaf the book closes and starts again. */
const leaves = (n: number) => Math.ceil(n / 2);
function Book({ photos, at, near, open }: Stage) {
  const count = leaves(photos.length), turned = mod(at, count + 1);
  const page = (i: number, side: "front" | "back", shown: boolean, load: boolean) => (
    <span className={`gx-page ${side}`} aria-hidden={!shown}>
      {photos[i] && <button type="button" tabIndex={shown ? 0 : -1} aria-label={`View photo: ${photos[i].alt}`} onClick={() => open(i)}><Pic photo={photos[i]} near={load} /><em>{photos[i].label}</em></button>}
    </span>
  );
  return (
    <div className="gx-book-box">
      <i className="gx-board" aria-hidden="true" />
      {Array.from({ length: count }, (_, j) => {
        const over = j < turned, load = near && Math.abs(j - turned) <= 2;
        return (
          <div key={j} className={`gx-leaf ${over ? "over" : ""}`} style={vars({ "--z": over ? j + 1 : count - j, "--late": `${turned === 0 ? (count - 1 - j) * 60 : 0}ms` })}>
            {page(2 * j, "front", j === turned, load)}{page(2 * j + 1, "back", j === turned - 1, load)}
          </div>
        );
      })}
    </div>
  );
}

/** -1 to 1, always the same for the same print, so each keeps its own place and angle. */
const noise = (k: number, salt: number) => { const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
/** Prints thrown on a table. Only the top few stay. */
function Toss({ photos, at, near, open }: Stage) {
  const n = photos.length, pile = Math.min(6, Math.max(3, n));
  return <>{near && Array.from({ length: pile }, (_, s) => at - pile + 1 + s).map((k) => {
    const i = mod(k, n), top = k === at;
    return (
      <button key={k} type="button" className="gx-print" tabIndex={top ? 0 : -1} aria-hidden={!top} aria-label={`View photo: ${photos[i].alt}`} onClick={() => open(i)}
        style={vars({ "--x": mod(k, 3) - 1 + noise(k, 1) * 0.25, "--y": noise(k, 2), "--r": `${noise(k, 3) * 13}deg`, "--from": k % 2 ? 1 : -1, "--late": `${k <= 0 ? Math.max(0, k + pile - 1) * 140 : 0}ms` })}>
        <span><Pic photo={photos[i]} near /></span><em>{photos[i].label}</em>
      </button>
    );
  })}</>;
}

function Bubbles({ photos, near, open }: Stage) {
  return <>{photos.map((p, i) => (
    <button key={i} type="button" className={`gx-bubble s${[0, 2, 1, 1, 0, 2, 0][i % 7]}`} style={vars({ "--i": i % 7, "--late": `${Math.min(i, 14) * 90}ms` })} aria-label={`View photo: ${p.alt}`} onClick={() => open(i)}>
      <span><Pic photo={p} near={near} /></span>
    </button>
  ))}</>;
}

function Line({ photos, near, open }: Stage) {
  return <>{photos.map((p, i) => (
    <div key={i} className="gx-peg">
      <button type="button" style={vars({ "--i": i % 5, "--lean": `${[-3, 2, -1.5, 3, -2.5][i % 5]}deg` })} aria-label={`View photo: ${p.alt}`} onClick={() => open(i)}>
        <span><Pic photo={p} near={near} /></span>{p.label && <em>{p.label}</em>}
      </button>
    </div>
  ))}</>;
}

/** Four sides; the one facing away takes the next photo. */
function Cube({ photos, at, near, open, jump }: Stage) {
  return (
    <div className="gx-cube-box" style={vars({ "--turn": `${at * -90}deg` })}>
      {[0, 1, 2, 3].map((k) => {
        const d = away(k, at, 4), i = mod(at + d, photos.length);
        return <button key={k} type="button" className={d === 0 ? "on" : ""} style={vars({ "--a": `${k * 90}deg` })} tabIndex={d ? -1 : 0} aria-hidden={d !== 0} aria-label={`View photo: ${photos[i].alt}`} onClick={() => (d ? jump(at + d) : open(i))}><Pic photo={photos[i]} near={near} /></button>;
      })}
    </div>
  );
}

/** Six tiles, turned over one per step in this order (tile 2 first), each to the next photo. */
const ORDER = [2, 5, 0, 4, 1, 3];
function Flip({ photos, at, near, open }: Stage) {
  const n = photos.length;
  /** The photo on a tile after so many turns. Seven instead of six where six would bring the same photo back every time. */
  const shown = (tile: number, turns: number) => mod(turns <= 0 ? tile : (turns - 1) * (6 % n ? 6 : 7) + ORDER.indexOf(tile) + 6, n);
  return <>{ORDER.map((_, tile) => {
    const turns = Math.max(0, Math.floor((at - 1 - ORDER.indexOf(tile)) / 6) + 1);
    const sides = turns % 2 ? [turns - 1, turns] : [turns, turns - 1];
    const now = shown(tile, turns);
    return (
      <button key={tile} type="button" className="gx-tile" aria-label={`View photo: ${photos[now].alt}`} onClick={() => open(now)}>
        <span style={{ transform: `rotateY(${turns * 180}deg)` }}>{sides.map((s, k) => <i key={k}><Pic photo={photos[shown(tile, s)]} near={near} /></i>)}</span>
      </button>
    );
  })}</>;
}

const KINDS: Record<string, Kind> = {
  fan: { View: Fan, every: 3800, arrows: true },
  film: { View: Film },
  wheel: { View: Wheel, every: 3200, arrows: true },
  slides: { View: Slides, every: 5200, arrows: true },
  book: { View: Book, every: 4200, arrows: true, steps: (n) => leaves(n) + 1 },
  toss: { View: Toss, every: 3000, arrows: true },
  bubbles: { View: Bubbles, long: true },
  line: { View: Line, long: true },
  cube: { View: Cube, every: 3600, arrows: true },
  flip: { View: Flip, every: 1700 },
};
export const isGalleryShow = (kind: string) => kind in KINDS;

export default function GalleryShow({ kind, photos }: { kind: string; photos: readonly Photo[] }) {
  const { View, every, arrows, steps, long } = KINDS[kind];
  const { text } = useInvitation().content;
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [near, setNear] = useState(false); // about to be seen: load the photos
  const [seen, setSeen] = useState(false); // has been on screen: play the entrance
  const [live, setLive] = useState(false); // on screen now
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [viewer, setViewer] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const playing = live && !paused && viewer === null;
  const n = photos.length;
  const few = long && !all && n > FEW;
  useEffect(() => { if (all) ScrollTrigger.refresh(); }, [all]); // the sections below moved down

  useEffect(() => {
    const el = root.current!;
    const soon = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); soon.disconnect(); } }, { rootMargin: "800px 0px" });
    const now = new IntersectionObserver((entries) => {
      const on = entries[entries.length - 1].isIntersecting;
      setLive(on);
      if (on) { setNear(true); setSeen(true); }
    }, { rootMargin: "-18% 0px" });
    soon.observe(el);
    now.observe(el);
    return () => { soon.disconnect(); now.disconnect(); };
  }, []);

  useEffect(() => {
    if (!playing || !every || n < 2) return;
    const id = window.setTimeout(() => setAt((a) => a + 1), every);
    return () => window.clearTimeout(id);
  }, [playing, every, at, n]);

  const swipe = arrows ? {
    onPointerDown: (e: ReactPointerEvent) => { start.current = { x: e.clientX, y: e.clientY }; swiped.current = false; },
    onPointerUp: (e: ReactPointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || Math.abs(e.clientX - s.x) < 40 || Math.abs(e.clientX - s.x) < Math.abs(e.clientY - s.y)) return;
      swiped.current = true; // the browser may still send a click after this
      setAt((a) => a + (e.clientX < s.x ? 1 : -1));
    },
    onPointerCancel: () => { start.current = null; },
    onClickCapture: (e: ReactMouseEvent) => { if (swiped.current) { e.stopPropagation(); swiped.current = false; } },
  } : {};
  const now = mod(at, n);

  return (
    <div className={`gx gx-${kind} ${seen ? "seen" : ""} ${playing ? "" : "still"}`} ref={root}>
      <div className="gx-stage" {...swipe}><View photos={few ? photos.slice(0, FEW) : photos} at={at} near={near} open={setViewer} jump={setAt} /></div>
      <div className="gx-bar">
        {few && <button type="button" className="outline-button light" onClick={() => setAll(true)}>{text.galleryMore} ({n})</button>}
        {arrows && n > 1 && <button type="button" className="round-button" onClick={() => setAt(at - 1)} aria-label="Previous photo"><ChevronLeft size={20} /></button>}
        {arrows && !steps && <button type="button" className="g360-label glass" onClick={() => setViewer(now)} aria-label={`Open photo: ${photos[now].alt}`}>
          <em>{String(now + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</em>{photos[now].label && <span>{photos[now].label}</span>}<Expand size={15} strokeWidth={1.6} />
        </button>}
        {(n > 1 || !every) && <button type="button" className="round-button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the gallery" : "Pause the gallery"}>{paused ? <Play size={17} /> : <Pause size={17} />}</button>}
        {arrows && n > 1 && <button type="button" className="round-button" onClick={() => setAt(at + 1)} aria-label="Next photo"><ChevronRight size={20} /></button>}
      </div>
      <PhotoViewer photos={photos} index={viewer} onChange={setViewer} />
    </div>
  );
}
