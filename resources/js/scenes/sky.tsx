import { useId, useState } from "react";
import { useInvitation } from "@/lib/content";
import { programIcons } from "@/components/Sections";
import { Star } from "lucide-react";
import type { SceneKit } from ".";
import { Beats, ChapterText, Cloud, HeroDate, Layer, Stage, useHero, useShots, vars } from "./kit";
import "./sky.css";

/** Kiddie party: up from the meadow in a hot-air balloon, past clouds and a rainbow, to the stars. */
const CRAYONS = ["#ff7b7b", "#ffc93c", "#5fb4f5", "#6fce7f", "#b79bf5", "#ff9f5a"];
const CLOUDS = [[6, 12, 46], [62, 34, 34], [-12, 62, 56], [48, 88, 50], [8, 118, 36], [66, 146, 44], [-6, 176, 48], [44, 206, 38], [14, 238, 52], [60, 266, 40]];

const World = () => (
  <Layer className="sky">
    <span className="sk-dawn" />
    <div className="sk-rainbow"><i /><i /><i /><i /><i /></div>
    {CLOUDS.map(([left, up, width], i) => <Cloud key={i} style={{ left: `${left}%`, width: `${width}%`, ...vars({ "--up": up, "--speed": 1 + (i % 3) * 0.25 }) }} />)}
    <div className="sk-stars">{Array.from({ length: 26 }, (_, i) => <Star key={i} size={10 + (i % 4) * 5} fill="currentColor" strokeWidth={0} style={{ left: `${(i * 37) % 97}%`, top: `${(i * 23) % 92}%`, animationDelay: `${(i % 7) * -0.5}s` }} />)}</div>
    <svg className="sk-hills" viewBox="0 0 400 160" preserveAspectRatio="none">
      <path fill="#a9dc8f" d="M0 70Q70 10 160 58T400 40V160H0Z" /><path fill="#83c96e" d="M0 110Q110 50 220 100T400 84V160H0Z" />
    </svg>
    <div className="sk-flowers">{Array.from({ length: 9 }, (_, i) => <i key={i} style={vars({ "--c": CRAYONS[i % 6], "--tall": `${26 + ((i * 17) % 34)}px` })} />)}</div>
  </Layer>
);

/** Every letter of the name is a balloon. They pop when tapped, and float back. */
function Hero() {
  const { t, full, nameTag: NameTag } = useHero();
  const [popped, setPopped] = useState<number | null>(null);
  let n = -1;
  return (
    <div className="scene-hero sk-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <NameTag className="sk-name hero-reveal" aria-label={full} style={vars({ "--len": Math.max(...full.split(" ").map((w) => w.length), 4) })}>
        {full.split(" ").map((word, w) => (
          <span key={w} aria-hidden="true">{[...word].map((letter) => {
            const i = ++n;
            return <b key={i} className={popped === i ? "pop" : ""} style={vars({ "--c": CRAYONS[i % 6], "--i": i })} onClick={() => setPopped(i)} onAnimationEnd={(e) => e.animationName === "sk-pop" && setPopped(null)}><em>{letter}</em></b>;
          })}</span>
        ))}
      </NameTag>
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
    <Stage id="story" className="sk-story" screens={chapters.length * 1.3 + 1}>
      <Cloud className="sk-drift" /><Cloud className="sk-drift two" />
      <svg className="sk-balloon" viewBox="0 0 220 300" aria-hidden="true">
        <defs>
          <clipPath id={`${id}a`}><path d="M110 4C48 4 8 50 8 104c0 56 56 88 78 118h48c22-30 78-62 78-118C212 50 172 4 110 4Z" /></clipPath>
          <clipPath id={`${id}b`}><circle cx="110" cy="102" r="58" /></clipPath>
        </defs>
        <g clipPath={`url(#${id}a)`}>
          {CRAYONS.map((c, i) => <rect key={c} x={8 + i * 34} width="35" height="230" fill={c} />)}
          <ellipse cx="58" cy="60" rx="26" ry="44" fill="#fff" opacity=".28" transform="rotate(24 58 60)" />
        </g>
        <circle cx="110" cy="102" r="64" fill="#fff" />
        <g>{chapters.map((_, i) => <g key={i} className="beat" style={vars({ "--i": i, "--n": chapters.length })}><image href={shot(i + 1).src} x="52" y="44" width="116" height="116" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}b)`} /></g>)}</g>
        <path d="M88 222 92 256M132 222 128 256M110 222V256" stroke="#8a5a36" strokeWidth="2.500" />
        <path d="M84 254h52l-6 38a6 6 0 0 1-6 5H96a6 6 0 0 1-6-5Z" fill="#c98a54" /><path d="M82 252h56v8H82Z" fill="#a56a3a" /><path d="M88 270h44M89 280h42" stroke="#a56a3a" strokeWidth="2" />
      </svg>
      <Beats className="sk-words">{(c) => <ChapterText c={c} />}</Beats>
    </Stage>
  );
}

/** A board game: follow the dotted road to the finish. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <ol className="sk-road">
      {program.map((p, i) => {
        const Icon = programIcons[p.icon] ?? Star;
        return <li key={i} style={vars({ "--c": CRAYONS[i % 6] })}><span aria-hidden="true"><Icon size={26} strokeWidth={2} /></span><div>{p.time && <time>{p.time}</time>}<h3>{p.title}</h3></div></li>;
      })}
    </ol>
  );
}

function Facts() {
  const { facts } = useInvitation().content;
  return <dl className="sk-stickers stagger">{facts.map((f, i) => <div key={i} style={vars({ "--c": CRAYONS[i % 6] })}><dt>{f.label}</dt><dd className={f.value.length > 5 ? "long" : ""}>{f.value}</dd></div>)}</dl>;
}

const Finale = () => <div className="sk-night" aria-hidden="true"><i />{Array.from({ length: 22 }, (_, i) => <Star key={i} size={7 + (i % 4) * 4} fill="currentColor" strokeWidth={0} style={{ left: `${(i * 41) % 96}%`, top: `${24 + ((i * 29) % 70)}%`, animationDelay: `${(i % 5) * -0.6}s` }} />)}</div>;

const kit: SceneKit = { World, Hero, Story, Program, Facts, Finale };
export default kit;
