import { Fragment } from "react";
import { useInvitation } from "@/lib/content";
import type { SceneKit } from ".";
import { Beats, ChapterText, HeroDate, Layer, Shot, Stage, useHero, useShots, vars } from "./kit";
import "./fiesta.css";

/** Reunions and everything else: a street under banderitas whose lights come on, one by one, as people scroll. */
const FLAGS = ["#ff6b57", "#ffc545", "#35b8a6", "#ff9ecb", "#5f8dfa"];
const HOUSES = [[15, 58], [11, 86], [17, 66], [13, 100], [15, 74], [12, 54], [17, 90]];

const World = () => (
  <Layer className="fiesta">
    <span className="fi-dusk" />
    <div className="fi-street">{HOUSES.map(([w, h], i) => <i key={i} style={{ width: `${w}%`, height: `${h}%` }}>{Array.from({ length: 6 }, (_, k) => <b key={k} style={vars({ "--at": ((i * 5 + k * 11) % 42) / 46 })} />)}</i>)}</div>
    {[0, 1, 2].map((row) => (
      <div key={row} className="fi-string" style={vars({ "--row": row })}>
        {Array.from({ length: 15 }, (_, i) => {
          const x = i / 14, drop = 4 * x * (1 - x);
          return row === 1
            ? <u key={i} style={vars({ "--drop": drop, "--at": i / 16 })} />
            : <i key={i} style={vars({ "--drop": drop, "--c": FLAGS[(i + row) % 5], "--i": i })} />;
        })}
      </div>
    ))}
  </Layer>
);

/** The event's name set as a street poster, one word to a line. */
function Hero() {
  const { t, full, nameTag: NameTag } = useHero();
  return (
    <div className="scene-hero fi-hero">
      <p className="eyebrow hero-reveal">{t.heroEyebrow}</p>
      <NameTag className="fi-poster hero-reveal" aria-label={full} style={vars({ "--words": full.split(" ").length })}>
        {full.split(" ").map((w, i) => <Fragment key={i}>{i > 0 && " "}<span aria-hidden="true" style={vars({ "--len": Math.max([...w].length, 3) })}>{w}</span></Fragment>)}
      </NameTag>
      <p className="wedding-label hero-reveal">{t.heroLabel}</p>
      <p className="hero-quote hero-reveal">{t.heroQuote}</p>
      <HeroDate />
    </div>
  );
}

function Story() {
  const { chapters } = useInvitation().content;
  const shot = useShots();
  const shout = chapters.map((c) => c.title.replace(/\*/g, "").replace(/\n/g, " ")).filter(Boolean);
  return (
    <Stage id="story" className="fi-story" screens={chapters.length * 1.3 + 1}>
      <div className="fi-rows" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((r) => <p key={r}>{Array.from({ length: 4 }, (_, k) => <span key={k}>{shout[(r + k) % Math.max(shout.length, 1)]} ✦ </span>)}</p>)}
      </div>
      <Beats className="fi-tickets">{(c, i) => <article><div className="fi-photo"><Shot photo={shot(i + 1)} /></div><div className="fi-text"><ChapterText c={c} /></div></article>}</Beats>
    </Stage>
  );
}

/** Tear-off tickets. */
function Program() {
  const { program } = useInvitation().content;
  return (
    <ol className="fi-stubs">
      {program.map((p, i) => <li key={i} className="reveal" style={vars({ "--c": FLAGS[i % 5] })}><span aria-hidden="true">{i + 1}</span><div>{p.time && <time>{p.time}</time>}<h3>{p.title}</h3></div></li>)}
    </ol>
  );
}

/** The scoreboard at the barangay court. */
function Facts() {
  const { facts } = useInvitation().content;
  return (
    <dl className="fi-board reveal">
      {facts.map((f, i) => (
        <div key={i}><dt>{f.label}</dt><dd><span className="sr-only">{f.value}</span><span aria-hidden="true">{(f.value.length > 8 ? [f.value] : [...f.value]).map((ch, k) => <i key={k}>{ch}</i>)}</span></dd></div>
      ))}
    </dl>
  );
}

const kit: SceneKit = { World, Hero, Story, Program, Facts };
export default kit;
