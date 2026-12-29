import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { Beats, ChapterText, HeroDate, HeroNames, Layer, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./ballroom.css";

/** Debut: the curtains part, eighteen candles light one by one, and a rose opens around the photos. */
const CANDLES = Array.from({ length: 18 }, (_, i) => 34 + Math.round(30 * Math.abs(Math.sin(i * 1.7)) + 22 * Math.abs(i - 8.5) / 8.5));
/** Petals per ring, from the outside in. */
const RINGS = [9, 8, 6, 5];

const World = () => (
  <Layer className="ballroom">
    <span className="br-glow" />
    <span className="br-floor" />
    <div className="br-candles">{CANDLES.map((h, i) => <i key={i} style={vars({ "--i": i, "--tall": `${h}px` })}><b /></i>)}</div>
    <span className="br-curtain" /><span className="br-curtain right" />
  </Layer>
);

function Hero({ emblem }: { emblem: string | null }) {
  const { t } = useHero();
  const shot = useShots();
  return (
    <div className="scene-hero br-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <div className="br-mirror hero-reveal"><Shot photo={shot(0)} eager />{emblem && <img className="scene-emblem" src={emblem} alt="" />}</div>
      <HeroNames />
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story() {
  const { chapters } = useInvitation().content;
  const shot = useShots();
  return (
    <Stage id="story" className="br-story" screens={chapters.length * 1.3 + 1}>
      <div className="br-rose" aria-hidden="true">
        {RINGS.map((count, ring) => Array.from({ length: count }, (_, k) => (
          <i key={`${ring}-${k}`} style={vars({ "--r": ring, "--turn": `${(360 / count) * k + ring * 21}deg` })} />
        )))}
        <div className="br-heart"><Beats>{(_, i) => <Shot photo={shot(i + 1)} />}</Beats></div>
      </div>
      <Beats className="br-words">{(c) => <ChapterText c={c} />}</Beats>
    </Stage>
  );
}

/** A grand staircase: every part of the night is one step wider than the last. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <ol className="br-stairs">
      {program.map((p, i) => (
        <li key={i} className="reveal" style={vars({ "--w": program.length > 1 ? i / (program.length - 1) : 1 })}>
          {p.time && <time>{p.time}</time>}<h3>{p.title}</h3>
        </li>
      ))}
    </ol>
  );
}

function Facts() {
  const { facts } = useInvitation().content;
  return <dl className="br-pearls stagger">{facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd className={f.value.length > 6 ? "long" : ""}>{f.value}</dd></div>)}</dl>;
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
