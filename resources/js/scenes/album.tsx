import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { ChapterText, HeroDate, HeroNames, Layer, Passing, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./album.css";

/** Anniversary: an old album on a desk. Its pages turn as people scroll, and the first photo gets its color back. */
const World = () => <Layer className="desk"><span className="ab-wood" /><span className="ab-lamp" /></Layer>;

const Corners = () => <span className="ab-corners" aria-hidden="true"><i /><i /><i /><i /></span>;

function Hero({ emblem }: { emblem: string | null }) {
  const { t, full } = useHero();
  const shot = useShots();
  return (
    <div className="scene-hero ab-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <div className="ab-prints hero-reveal">
        <figure className="ab-print under" aria-hidden="true"><Shot photo={shot(1)} eager /></figure>
        <figure className="ab-print"><Shot photo={shot(0)} eager /><Corners /><figcaption>{full}</figcaption></figure>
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
  const leaves = chapters.length + 1; // the cover turns too
  return (
    <Stage id="story" className="ab-story" screens={leaves * 1.15 + 1}>
      <div className="ab-book" style={vars({ "--l": leaves })}>
        <div className="ab-leaf ab-end"><div className="ab-face">
          <div className="ab-photo tall"><Shot photo={shot(chapters.length + 1)} /><Corners /></div>
          <p className="ab-caption">{full}</p><p className="ab-date">{dateText}</p>
        </div></div>
        {chapters.map((c, i) => (
          <div key={i} className="ab-leaf" style={vars({ "--i": i + 1 })}>
            <div className="ab-face"><div className="ab-photo"><Shot photo={shot(i + 1)} /><Corners /></div><ChapterText c={c} /></div>
            <div className="ab-face back" aria-hidden="true"><div className="ab-photo tall"><Shot photo={shot(i + 2)} /><Corners /></div></div>
          </div>
        ))}
        <div className="ab-leaf" style={vars({ "--i": 0 })}>
          <div className="ab-face ab-cover">{emblem && <img src={emblem} alt="" />}<p>{full}</p></div>
          <div className="ab-face back" aria-hidden="true"><div className="ab-photo tall"><Shot photo={shot(0)} /><Corners /></div></div>
        </div>
      </div>
    </Stage>
  );
}

/** A strip of film, one frame for each part of the day. */
function Program() {
  const { program } = useInvitation().content;
  return <ol className="ab-film">{program.map((p, i) => <li key={i} className="reveal"><div>{p.time && <time>{p.time}</time>}<h3>{p.title}</h3></div></li>)}</ol>;
}

/** Numbers roll up like the years on a counter; words simply stand there. */
function Facts() {
  const { facts } = useInvitation().content;
  return (
    <Passing className="ab-counters">
      <dl>{facts.map((f, i) => (
        <div key={i}>
          <dt>{f.label}</dt>
          <dd className={f.value.length > 6 ? "long" : ""}>
            <span className="sr-only">{f.value}</span>
            <span aria-hidden="true">{[...f.value].map((ch, k) => /\d/.test(ch)
              ? <i key={k} className="ab-wheel"><b style={vars({ "--d": Number(ch) + 10 })}>{Array.from({ length: 20 }, (_, d) => <u key={d}>{d % 10}</u>)}</b></i>
              : <i key={k}>{ch === " " ? "\u00a0" : ch}</i>)}</span>
          </dd>
        </div>
      ))}</dl>
    </Passing>
  );
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
