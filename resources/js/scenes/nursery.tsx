import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { Beats, ChapterText, Cloud, HeroDate, HeroNames, Layer, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./nursery.css";

/** Baby shower: a crib mobile sways, clouds part around the moon, and a balloon bursts into pink and blue. */
const PASTELS = ["#f7b6cc", "#a9cff2", "#fbe3a1", "#bfe3c8", "#d3c3f3"];
const TOYS = [
  "M30 4 37 22 56 23 41 35 46 54 30 43 14 54 19 35 4 23 23 22Z",
  "M38 4A27 27 0 1 0 56 40 22 22 0 0 1 38 4Z",
  "M30 54C-6 30 6 4 22 8c5 1 8 6 8 10 0-4 3-9 8-10 16-4 28 22-8 46Z",
  "M16 46a13 13 0 0 1 0-26A17 17 0 0 1 47 18a14 14 0 0 1-2 28Z",
  "M14 48V34C2 30 4 10 20 10c6-6 32-6 34 12v26h-9V38H25v10ZM8 26c-4 8-6 14-2 20",
];

const World = () => (
  <Layer className="nursery">
    <span className="nu-blush" />
    {[[-12, 8, 62, 0.5], [54, 26, 58, 0.9], [-20, 48, 70, 1.2], [46, 66, 64, 0.7], [-8, 86, 56, 1]].map(([left, top, width, speed], i) => (
      <Cloud key={i} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, ...vars({ "--s": speed * (i % 2 ? -1 : 1) }) }} />
    ))}
  </Layer>
);

function Hero() {
  const { t } = useHero();
  const shot = useShots();
  return (
    <div className="scene-hero nu-hero">
      <div className="nu-mobile" aria-hidden="true">
        <span className="nu-bar" />
        {TOYS.map((d, i) => <i key={i} style={vars({ "--i": i, "--long": [58, 104, 40, 92, 62][i], "--c": PASTELS[i] })}><svg viewBox="0 0 60 60"><path d={d} /></svg></i>)}
      </div>
      <div className="nu-moon hero-reveal"><Shot photo={shot(0)} eager /></div>
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <HeroNames />
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story({ emblem }: { emblem: string | null }) {
  const { chapters } = useInvitation().content;
  const shot = useShots();
  return (
    <Stage id="story" className="nu-story" screens={chapters.length * 1.2 + 2}>
      <div className="nu-sky" aria-hidden="true">
        <div className="nu-moon big"><Beats>{(_, i) => <Shot photo={shot(i + 1)} />}</Beats></div>
        <div className="nu-balloon">{emblem && <img src={emblem} alt="" />}</div>
        <div className="nu-burst">{Array.from({ length: 54 }, (_, i) => {
          const a = i * 2.4, r = 14 + ((i * 31) % 40);
          return <i key={i} style={vars({ "--x": `${(Math.cos(a) * r).toFixed(1)}vmin`, "--y": `${(Math.sin(a) * r).toFixed(1)}vmin`, "--c": i % 2 ? "#ff8fb6" : "#6db8f5", "--w": `${8 + ((i * 7) % 13)}px` })} />;
        })}</div>
      </div>
      <Beats className="nu-words">{(c) => <ChapterText c={c} />}</Beats>
      {[0, 1, 2, 3, 4, 5].map((i) => <Cloud key={i} className="nu-part" style={vars({ "--i": i, "--side": i % 2 ? 1 : -1 })} />)}
    </Stage>
  );
}

/** Washing day: every part of the afternoon hangs on the line as a tiny onesie. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <ol className="nu-line">
      {program.map((p, i) => (
        <li key={i} style={vars({ "--c": PASTELS[i % 5], "--i": i })}>
          <svg viewBox="0 0 160 170" preserveAspectRatio="none" aria-hidden="true"><path d="M52 6c8 14 48 14 56 0l20 6 30 40-22 22-12-10v52c0 6-20 12-24 46H60c-4-34-24-40-24-46V64L24 74 2 52l30-40Z" /></svg>
          <div>{p.time && <time>{p.time}</time>}<h3>{p.title}</h3></div>
        </li>
      ))}
    </ol>
  );
}

/** Wooden blocks. */
function Facts() {
  const { facts } = useInvitation().content;
  return <dl className="nu-blocks stagger">{facts.map((f, i) => <div key={i} style={vars({ "--c": PASTELS[i % 5] })}><dt>{f.label}</dt><dd className={f.value.length > 3 ? "long" : ""}>{f.value}</dd></div>)}</dl>;
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
