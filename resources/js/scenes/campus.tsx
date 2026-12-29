import { useRef, type CSSProperties } from "react";
import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { ChapterText, clamp01, HeroDate, HeroNames, Layer, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./campus.css";

/** Graduation: scrolling walks the graduate sideways across campus, from night to morning, until the caps fly. */
const Cap = ({ className, style }: { className?: string; style?: CSSProperties }) => (
  <svg className={`cap ${className ?? ""}`} style={style} viewBox="0 0 100 70" aria-hidden="true">
    <path d="M24 34v17c9 10 43 10 52 0V34L50 46Z" fill="#101c42" /><path d="M50 4 98 25 50 46 2 25Z" fill="#1d2f69" /><path d="M50 4 98 25 50 30 2 25Z" fill="#2d458e" />
    <path d="M50 25 86 31V56" fill="none" stroke="var(--gold)" strokeWidth="2.500" /><path d="M82 54h8l2 13H80Z" fill="var(--gold)" />
  </svg>
);

const SKYLINE = "M0 120V84h26V70h34v14h20V46h8V30l10-14 10 14v16h8v38h40V62h12l22-16 22 16h12v22h30V52h44v32h18V66h36v18h28V38h6l14-12 14 12h6v46h34V74h40V120Z";

const World = () => (
  <Layer className="campus">
    <span className="cp-dawn" /><span className="cp-stars" /><span className="cp-sun" />
    {[0, 1].map((k) => <svg key={k} className={`cp-skyline ${k ? "near" : ""}`} viewBox="0 0 1000 120" preserveAspectRatio="none"><path d={SKYLINE} /><path d={SKYLINE} transform="translate(484 0)" /><path d={SKYLINE} transform="translate(968 0)" /></svg>)}
  </Layer>
);

function Hero({ emblem }: { emblem: string | null }) {
  const { t, startsAt } = useHero();
  const shot = useShots();
  const year = startsAt === null ? "" : String(new Date(startsAt).getFullYear());
  return (
    <div className="scene-hero cp-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <div className="cp-portrait hero-reveal">
        {year && <><b aria-hidden="true">{year.slice(0, 2)}</b><b aria-hidden="true">{year.slice(2)}</b></>}
        <Shot photo={shot(0)} eager />
        {emblem && <img className="scene-emblem" src={emblem} alt="" />}
      </div>
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <HeroNames />
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story({ emblem }: { emblem: string | null }) {
  const { chapters } = useInvitation().content;
  const { full, dateText } = useHero();
  const shot = useShots();
  const track = useRef<HTMLDivElement>(null);
  const walker = useRef<SVGSVGElement>(null);
  const n = chapters.length;
  return (
    <Stage id="story" className="cp-story" screens={n * 1.3 + 2}
      onMove={(p) => {
        // Stand still at each stop long enough to read it, then walk on to the next.
        const along = clamp01(p / 0.78) * n, stop = Math.floor(along), f = clamp01((along - stop - 0.42) / 0.58);
        const walked = stop + f * f * (3 - 2 * f);
        track.current?.style.setProperty("--walked", walked.toFixed(4));
        walker.current?.style.setProperty("--leg", Math.sin(walked * Math.PI * 7).toFixed(3));
      }}>
      <div ref={track} className="cp-track" style={vars({ "--n": n })}>
        <span className="cp-ground" />
        {chapters.map((c, i) => (
          <article key={i} className="cp-stop" style={vars({ "--i": i })}>
            <div className="cp-board"><Shot photo={shot(i + 1)} /><i /><i /></div>
            <div className="cp-text"><ChapterText c={c} /></div>
            <svg className="cp-tree" viewBox="0 0 80 130" aria-hidden="true"><path d="M37 60h6v70h-6Z" /><circle cx="40" cy="42" r="34" /><circle cx="22" cy="60" r="20" /><circle cx="60" cy="60" r="20" /></svg>
          </article>
        ))}
        <article className="cp-stop cp-finish" style={vars({ "--i": n })}>
          <div className="cp-diploma">{emblem && <img src={emblem} alt="" />}<p>{full}</p><small>{dateText}</small></div>
        </article>
      </div>
      <svg ref={walker} className="cp-walker" viewBox="0 0 90 150" aria-hidden="true">
        <path className="leg a" d="M38 112h8v34H34v-6h4Z" /><path className="leg b" d="M46 112h8v28h6v6H46Z" />
        <path d="M45 42c16 0 20 14 26 78H19c6-64 10-78 26-78Z" fill="#1d2f69" /><path d="M41 44h8l3 76H38Z" fill="var(--gold)" />
        <circle cx="45" cy="30" r="14" fill="#c98d63" /><path d="M31 28c0-22 28-22 28 0-8-6-20-6-28 0Z" fill="#241712" />
        <g className="cp-hat"><path d="M31 18v7c5 5 23 5 28 0v-7l-14 6Z" fill="#101c42" /><path d="M45 4 75 14 45 25 15 14Z" fill="#2d458e" /><path d="M45 14 67 17v13" stroke="var(--gold)" strokeWidth="2" fill="none" /></g>
      </svg>
      <div className="cp-toss" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <Cap key={i} style={vars({ "--x": `${(i * 37) % 92}%`, "--up": 60 + ((i * 29) % 62), "--spin": `${(i % 2 ? -1 : 1) * (160 + i * 46)}deg`, "--w": `${54 + ((i * 13) % 46)}px`, "--late": ((i * 7) % 10) / 34 })} />)}</div>
    </Stage>
  );
}

/** A class timetable. */
function Program() {
  const { program } = useInvitation().content;
  return <ol className="cp-timetable reveal">{program.map((p, i) => <li key={i}><time>{p.time}</time><h3>{p.title}</h3></li>)}</ol>;
}

/** The transcript, with the logo as its seal. */
function Facts() {
  const { facts } = useInvitation().content;
  const { full } = useHero();
  return <div className="cp-transcript reveal"><p>{full}</p><dl>{facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl><Cap className="cp-stamp" /></div>;
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
