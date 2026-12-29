import { useId } from "react";
import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { Beats, ChapterText, HeroDate, HeroNames, Layer, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./window.css";

/** Christening: a stained-glass window takes on color pane by pane, and its light spreads down the page. */
const GLASS = ["#7db7e0", "#f2c75f", "#e58fa6", "#74b89c", "#a297de", "#f7e2a0", "#5f9fd2"];
const CENTER = [150, 176], SPOKES = 14, RADII = [60, 104, 158, 226, 330];

/** The panes between two circles, one per spoke, in an order that looks unplanned. */
const PANES = RADII.slice(1).flatMap((outer, ring) => Array.from({ length: SPOKES }, (_, k) => {
  const at = (r: number, step: number) => { const a = ((step + (ring % 2) / 2) / SPOKES) * Math.PI * 2; return `${(CENTER[0] + r * Math.cos(a)).toFixed(1)} ${(CENTER[1] + r * Math.sin(a)).toFixed(1)}`; };
  const inner = RADII[ring];
  return { d: `M${at(inner, k)}L${at(outer, k)}A${outer} ${outer} 0 0 1 ${at(outer, k + 1)}L${at(inner, k + 1)}A${inner} ${inner} 0 0 0 ${at(inner, k)}Z`, color: GLASS[(k * 3 + ring * 2) % GLASS.length], order: (k * 5 + ring * 9) % SPOKES + ring * 6 };
}));
const LAST = Math.max(...PANES.map((p) => p.order));

const Dove = ({ className }: { className: string }) => (
  <svg className={className} viewBox="0 0 120 92" aria-hidden="true">
    <path className="wing" d="M52 50C42 34 40 18 50 3c3 13 10 20 20 26-2 10-7 17-18 21Z" />
    <path d="M6 60c14-3 24-7 34-12 8-5 17-6 26-4 9 1 17-1 23-8 5-6 13-8 20-4l9 5-9 3c-3 17-19 33-43 34-13 1-22-3-29-9-9 2-19 2-31-5Z" />
    <path className="wing front" d="M46 52C31 40 25 25 29 6c9 12 20 18 35 22 3 12-3 21-18 24Z" />
  </svg>
);

const World = () => (
  <Layer className="nave"><span className="wn-light" /><span className="wn-light two" /><span className="wn-light three" /><span className="wn-beams" /></Layer>
);

function Hero({ emblem }: { emblem: string | null }) {
  const { t } = useHero();
  const shot = useShots();
  return (
    <div className="scene-hero wn-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <div className="wn-arch hero-reveal"><Shot photo={shot(0)} eager /><span aria-hidden="true" /><Dove className="wn-dove" /></div>
      {emblem && <img className="scene-emblem hero-reveal" src={emblem} alt="" />}
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <HeroNames />
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story() {
  const { chapters } = useInvitation().content;
  const shot = useShots();
  const id = useId();
  return (
    <Stage id="story" className="wn-story" screens={chapters.length * 1.4 + 1}>
      <div className="wn-window" aria-hidden="true">
        <svg viewBox="0 0 300 420">
          <clipPath id={id}><path d="M8 412V160C8 70 74 8 150 8s142 62 142 152v252Z" /></clipPath>
          <g clipPath={`url(#${id})`}>
            <rect width="300" height="420" fill="#fff" opacity=".55" />
            {PANES.map((p, i) => <path key={i} className="pane" d={p.d} fill={p.color} style={vars({ "--o": p.order / LAST })} />)}
          </g>
          <circle cx={CENTER[0]} cy={CENTER[1]} r="60" className="lead" />
          <path d="M8 412V160C8 70 74 8 150 8s142 62 142 152v252Z" className="lead frame" />
        </svg>
        <div className="wn-rose"><Beats>{(_, i) => <Shot photo={shot(i + 1)} />}</Beats></div>
        <Dove className="wn-dove fly" />
      </div>
      <Beats className="wn-words">{(c) => <ChapterText c={c} />}</Beats>
    </Stage>
  );
}

/** The leaflet handed out at the church door. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <div className="wn-leaflet reveal">
      <Dove className="wn-dove" />
      <ol>{program.map((p, i) => <li key={i}><h3>{p.title}</h3>{p.time && <time>{p.time}</time>}</li>)}</ol>
    </div>
  );
}

function Facts() {
  const { facts } = useInvitation().content;
  return <dl className="wn-niches stagger">{facts.map((f, i) => <div key={i} style={vars({ "--c": GLASS[i % GLASS.length] })}><dt>{f.label}</dt><dd className={f.value.length > 6 ? "long" : ""}>{f.value}</dd></div>)}</dl>;
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
