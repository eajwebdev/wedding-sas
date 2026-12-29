import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  Baby, Ban, BookOpen, Cake, Camera, Car, Church, Crown, Flame, Flower2, Gem, Gift, GraduationCap, Heart, HeartHandshake, House, Mail, MapPin,
  MessageCircleHeart, Mic, Music, PartyPopper, Plane, Plus, Puzzle, Star, ToyBrick, Trophy, UtensilsCrossed, WandSparkles, Wine, type LucideIcon,
} from "lucide-react";
import { mapPlace, useInvitation } from "@/lib/content";
import SplitTitle from "@/components/SplitTitle";

/** Text typed in the dashboard: new lines become line breaks, and *words between asterisks* go through `accent`. */
export function Rich({ text, accent }: { text: string; accent: (words: string) => ReactNode }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>{i > 0 && <br />}{line.split(/\*([^*]+)\*/).map((part, j) => (j % 2 ? <Fragment key={j}>{accent(part)}</Fragment> : part))}</Fragment>
  ));
}

/** Centred eyebrow + big title used by the guide sections. */
export function Heading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="guide-heading">
      {eyebrow && <p className="eyebrow reveal">{eyebrow}</p>}
      {title && <SplitTitle className="display-title centered" lines={title.split("\n")} />}
    </div>
  );
}

export function Countdown() {
  const { startsAt, endsAt, dateText, content: { text: t } } = useInvitation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startsAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startsAt]);

  const note = (small: string, title: string, body: string) => (
    <div className="countdown-pending glass"><span className="eyebrow">{small}</span><strong>{title}</strong><p>{body}</p></div>
  );
  if (startsAt === null || endsAt === null) return note("", t.countdownPendingTitle, t.countdownPendingText);
  if (now >= endsAt) return note(dateText, t.countdownDoneTitle, t.countdownDoneText);
  if (now >= startsAt) return note(dateText, t.countdownTodayTitle, t.countdownTodayText);

  const left = startsAt - now;
  const units: [number, string][] = [
    [Math.floor(left / 86400000), t.countdownDays],
    [Math.floor((left / 3600000) % 24), t.countdownHours],
    [Math.floor((left / 60000) % 60), t.countdownMinutes],
    [Math.floor((left / 1000) % 60), t.countdownSeconds],
  ];
  return (
    <div className="countdown" role="timer" aria-label="Countdown">
      {units.map(([value, label], i) => (
        <div key={i} className="time-unit glass">
          <strong key={value} className="tick">{String(value).padStart(2, "0")}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

export const programIcons: Record<string, LucideIcon> = {
  rings: Gem, car: Car, mic: Mic, heart: HeartHandshake, utensils: UtensilsCrossed, cake: Cake,
  music: Music, puzzle: Puzzle, message: MessageCircleHeart, trophy: Trophy, camera: Camera, wine: Wine,
  crown: Crown, flower: Flower2, candle: Flame, gift: Gift, church: Church, party: PartyPopper, baby: Baby, cap: GraduationCap,
  book: BookOpen, star: Star, wand: WandSparkles,
};

/** Vertical program; Home.tsx draws the gold line down it as the guest scrolls. */
export function ProgramTimeline() {
  const { program } = useInvitation().content;
  return (
    <div className="timeline">
      <span className="timeline-track" aria-hidden="true"><span className="timeline-progress" /></span>
      <ol>
        {program.map((item, i) => {
          const Icon = programIcons[item.icon] ?? HeartHandshake;
          return (
            <li key={i} className="timeline-item reveal">
              {item.time && <time className="timeline-time">{item.time}</time>}
              <span className="timeline-node" aria-hidden="true"><Icon size={17} strokeWidth={1.4} /></span>
              <div className="timeline-body glass"><h3>{item.title}</h3></div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Palette swatches, attire per role, and what to avoid. */
export function ColorMotif() {
  const { motif } = useInvitation().content;
  const colors = motif.palette.map((c) => c.hex);
  return (
    <div className="motif">
      {motif.intro && <p className="motif-intro reveal">{motif.intro}</p>}
      {colors.length > 0 && <div className="motif-ribbon reveal" style={{ background: colors.length > 1 ? `linear-gradient(90deg,${colors.join(",")})` : colors[0] }} aria-hidden="true" />}
      <ul className="swatches stagger">
        {motif.palette.map((c, i) => (
          <li key={i} className="swatch">
            <span className="swatch-chip" style={{ background: c.hex }} aria-hidden="true" />
            <strong>{c.name}</strong>
            <small>{c.note}</small>
          </li>
        ))}
      </ul>
      <div className="attire-grid stagger">
        {motif.attire.map((a, i) => (
          <article key={i} className="attire-card glass"><p className="eyebrow">{a.role}</p><p>{a.detail}</p></article>
        ))}
      </div>
      {motif.avoid && (
        <p className="motif-avoid reveal">
          <span className="avoid-chip" aria-hidden="true"><Ban size={15} strokeWidth={1.6} /></span>
          {motif.avoid}
        </p>
      )}
    </div>
  );
}

export const giftIcons: Record<string, LucideIcon> = { envelope: Mail, plane: Plane, home: House, heart: Heart, gift: Gift, book: BookOpen, baby: Baby, toy: ToyBrick };

export function GiftGuide() {
  const { gifts } = useInvitation().content;
  return (
    <div className="gifts">
      {gifts.intro && <p className="motif-intro reveal">{gifts.intro}</p>}
      <ul className="gift-grid stagger">
        {gifts.items.map((g, i) => {
          const Icon = giftIcons[g.icon] ?? Heart;
          return (
            <li key={i} className="gift-card glass">
              <span className="gift-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="gift-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.4} /></span>
              <h3>{g.title}</h3>
              <p>{g.detail}</p>
            </li>
          );
        })}
      </ul>
      {gifts.accounts.length > 0 && (
        <dl className="gift-accounts glass reveal">
          {gifts.accounts.map((a, i) => <div key={i}><dt>{a.label}</dt><dd>{a.name}<small>{a.number}</small></dd></div>)}
        </dl>
      )}
      {gifts.note && <p className="gift-note reveal">{gifts.note}</p>}
    </div>
  );
}

/** Named people in groups: 18 Roses, ninongs and ninangs, an entourage, a committee. One name per line in the dashboard. */
export function PeopleGroups() {
  const { people } = useInvitation().content;
  return (
    <div className="people stagger">
      {people.map((g, i) => {
        const Icon = programIcons[g.icon] ?? HeartHandshake;
        const names = g.names.split("\n").map((n) => n.trim()).filter(Boolean);
        return (
          <article key={i} className="people-card glass">
            <span className="gift-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.4} /></span>
            <h3>{g.title}</h3>
            {g.note && <p>{g.note}</p>}
            <ol className={names.length > 9 ? "two" : ""}>{names.map((n, j) => <li key={j}>{n}</li>)}</ol>
          </article>
        );
      })}
    </div>
  );
}

/** Big short answers with a small label: "40 / years old", "Cum Laude / class of 2027". */
export function Facts() {
  const { facts } = useInvitation().content;
  return (
    <dl className="facts stagger">
      {facts.map((f, i) => <div key={i} className="fact glass"><dt>{f.label}</dt><dd className={f.value.length > 7 ? "long" : ""}>{f.value}</dd></div>)}
    </dl>
  );
}

/** Map to the venue plus tap-to-open answers to the questions guests usually message about. */
export function GuestNotes() {
  const invitation = useInvitation();
  const { venueName, content: { venue, faq, text } } = invitation;
  const place = encodeURIComponent(mapPlace(invitation));
  return (
    <div className="notes">
      {venue.address && (
        <figure className="notes-map glass reveal">
          <iframe title={`Map to ${venueName || venue.address}`} src={`https://maps.google.com/maps?q=${place}&z=14&output=embed`}
            loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          <figcaption>
            <span><strong>{venueName}</strong>{venue.address}</span>
            <a className="outline-button light" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${place}`}>
              <MapPin size={16} /> {text.detailsDirections}</a>
          </figcaption>
        </figure>
      )}
      <div className="faq stagger">
        {faq.map((item, i) => (
          <details key={i} className="faq-item glass">
            <summary>{item.q}<Plus size={18} strokeWidth={1.5} aria-hidden="true" /></summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
