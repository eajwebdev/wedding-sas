import { useRef } from "react";
import { useInvitation } from "@/lib/content";
import { monogramText } from "@/lib/emblem";
import type { SceneKit } from ".";
import { Beats, ChapterText, clamp01, HeroDate, HeroNames, Layer, Passing, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./record.css";

/** Birthday: a record spins as people scroll, each chapter is a track, and the age counts up beside it. */
const World = () => <Layer className="record"><span className="rc-sun" /><span className="rc-shade" /></Layer>;

function Hero() {
  const { t, content } = useHero();
  const shot = useShots();
  const big = monogramText(content).replace(/\s/g, "");
  return (
    <div className="scene-hero rc-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <p className="rc-number hero-reveal" aria-hidden="true" style={{ ...vars({ "--len": Math.max(big.length, 2) }), backgroundImage: `linear-gradient(160deg,rgba(var(--hi-rgb),.3),rgba(var(--gold-rgb),.26)),url("${shot(0).src}")` }}>{big}</p>
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <HeroNames />
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story() {
  const { content } = useInvitation();
  const shot = useShots();
  const counter = useRef<HTMLSpanElement>(null);
  const age = /^\d{1,3}$/.test(content.monogram.trim()) ? Number(content.monogram) : 0;
  return (
    <Stage id="story" className="rc-story" screens={content.chapters.length * 1.4 + 1}
      onMove={(p) => { if (counter.current) counter.current.textContent = String(Math.round(clamp01(p * 1.25) * age)); }}>
      {age > 0 && <span ref={counter} className="rc-count" aria-hidden="true">0</span>}
      <div className="rc-player" aria-hidden="true">
        <div className="rc-disc"><div className="rc-label"><Beats>{(_, i) => <Shot photo={shot(i + 1)} />}</Beats></div></div>
        <span className="rc-shine" />
        <span className="rc-arm" />
      </div>
      <Beats className="rc-words">{(c, i) => <><span className="rc-track" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><div><ChapterText c={c} /></div></>}</Beats>
    </Stage>
  );
}

/** The back of the sleeve: a track list. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <ol className="rc-setlist">
      {program.map((p, i) => <li key={i} className="reveal"><h3>{p.title}</h3><i aria-hidden="true" />{p.time && <time>{p.time}</time>}</li>)}
    </ol>
  );
}

/** Each number runs across the whole screen, every other row the opposite way. */
function Facts() {
  const { facts } = useInvitation().content;
  return (
    <Passing className="rc-ticker">
      <ul>{facts.map((f, i) => (
        <li key={i}>
          <span className="sr-only">{f.value} {f.label}</span>
          <div aria-hidden="true">{Array.from({ length: 6 }, (_, k) => <span key={k}><b>{f.value}</b>{f.label}</span>)}</div>
        </li>
      ))}</ul>
    </Passing>
  );
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
