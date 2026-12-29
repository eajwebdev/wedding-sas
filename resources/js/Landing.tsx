import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowRight, CalendarHeart, CalendarPlus, ChevronDown, ClipboardList, Gift, Images, Link2, ListMusic, MapPin, MessageSquareHeart, Palette, Shirt, SlidersHorizontal, UsersRound,
} from "lucide-react";
import type { Theme } from "@/lib/content";
import { fullName } from "@/lib/events";
import { loadFonts, themeVars } from "@/lib/theme";
import { saleEnds, type Offer } from "@/lib/trial";
import "../css/landing.css";

/** What InvitationController::home puts in the page. */
type Kind = {
  id: string; label: string; noun: string; pitch: string; features: string[]; theme: Theme; hero: string;
  names: { first: string; second: string }; heroLabel: string; date: string; place: string; photo: { src: string; x: number; y: number }; offer: Offer | null;
};
type Data = { events: Kind[]; days: number | null };

const FIRST = "wedding";
const vars = (e: Kind) => themeVars(e.theme) as CSSProperties;
const focus = (e: Kind): CSSProperties => ({ objectPosition: `${e.photo.x * 100}% ${e.photo.y * 100}%` });

const GUESTS = [
  [MapPin, "The map and directions", "One tap opens the way to your venue."],
  [CalendarPlus, "Your date in their calendar", "With a live countdown until the day."],
  [ListMusic, "The program", "What happens, and at what time."],
  [Images, "Your photos and music", "Thirteen moving galleries, from film strips to a Ferris wheel."],
  [Shirt, "What to wear, what to bring", "Dress code, colors, gift ideas and questions answered."],
  [MessageSquareHeart, "A reply button", "Coming or not, how many, and a message for you."],
] as const;
const HOST = [
  [ClipboardList, "A headcount that adds itself up", "See who is coming and download the list for your caterer."],
  [UsersRound, "Personal links", "Set how many seats each guest or family gets."],
  [SlidersHorizontal, "A question of your own", "Ask about allergies, shirt sizes or song requests."],
  [Palette, "Designs you can change", "Colors, fonts and layout, with a preview while you edit."],
] as const;

/** The event's own first screen, small: same photo, colors, fonts and layout as its sample. */
function Phone({ event: e }: { event: Kind }) {
  return (
    <a className={`l-phone ${e.hero}`} href={`/samples/${e.id}`} aria-label={`Open the ${e.noun} sample`}>
      <img key={e.id} src={e.photo.src} alt="" style={focus(e)} />
      <span className="l-phone-words">
        <small>{e.heroLabel}</small>
        <strong className={fullName(e.names).length > 14 ? "long" : ""}>{e.names.first}{e.names.second && <><em>&</em>{e.names.second}</>}</strong>
        <span>{e.date}</span>
        <span>{e.place}</span>
      </span>
    </a>
  );
}

export default function Landing() {
  const [{ events, days }] = useState<Data>(() => JSON.parse(document.getElementById("wedding-data")?.textContent ?? "null"));
  const [picked, setPicked] = useState(FIRST);
  const event = events.find((e) => e.id === picked) ?? events[0];
  const sale = event.offer?.sale;
  const paid = events.some((e) => e.offer);

  useEffect(() => {
    loadFonts(["Manrope", ...events.map((e) => e.theme.serif)]);
    // The page is drawn after loading, so a link to a section (/#events) has to be followed by hand.
    document.getElementById(window.location.hash.slice(1) || "-")?.scrollIntoView();
  }, [events]);
  useEffect(() => {
    loadFonts([event.theme.sans, event.theme.script]);
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", event.theme.background);
  }, [event]);

  return (
    <div className="landing">
      <div className="l-hero" style={vars(event)}>
        <header className="l-top">
          <a className="l-brand" href="/"><CalendarHeart size={20} strokeWidth={1.6} /> Event Invitations</a>
          <nav><a href="#events">Samples</a><a href="/login">Sign in</a></nav>
        </header>
        <main className="l-hero-grid">
          <div className="l-hero-text">
            <h1>One link invites everyone to your <span key={event.id}>{event.noun}</span></h1>
            <p>Make an invitation website with the map, the program and a reply button. Send it by chat and watch the replies come in.</p>
            <div className="l-chips" role="group" aria-label="Choose an event to preview">
              {events.map((e) => <button key={e.id} type="button" aria-pressed={e.id === event.id} onClick={(ev) => { setPicked(e.id); ev.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }}>{e.label}</button>)}
            </div>
            <div className="l-actions">
              <a className="l-button" href={`/create?event=${event.id}`}>Create yours free <ArrowRight size={17} /></a>
              <a className="l-button quiet" href={`/samples/${event.id}`}>See this sample</a>
            </div>
            <p className="l-small">{sale ? `${sale.name} for ${event.label.toLowerCase()} is on until ${saleEnds(sale.endsAt)}. ` : ""}No credit card needed.</p>
          </div>
          <Phone event={event} />
        </main>
      </div>

      <section className="l-section" id="events">
        <h2>Every celebration gets its own design</h2>
        <p className="l-lead">Open any sample to see it the way a guest would.</p>
        <ul className="l-events">
          {events.map((e) => (
            <li key={e.id} style={vars(e)}>
              <a className="l-event-photo" href={`/samples/${e.id}`} tabIndex={-1} aria-hidden="true"><img src={e.photo.src} alt="" loading="lazy" style={{ objectPosition: `${e.photo.x * 100}% 0` }} /></a>
              <div className="l-event-body">
                <h3>{e.label}</h3>
                {e.offer?.sale && <p className="l-promo">{e.offer.sale.name} until {saleEnds(e.offer.sale.endsAt)}</p>}
                <p>{e.pitch}</p>
                <ul>{e.features.map((f) => <li key={f}>{f}</li>)}</ul>
                <div className="l-event-links">
                  <a className="l-button" href={`/create?event=${e.id}`} aria-label={`Create a ${e.label} invitation`}>Create</a>
                  <a href={`/samples/${e.id}`} aria-label={`See the ${e.label} sample`}>See sample</a>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="l-section l-both">
        <div>
          <h2>What your guests open</h2>
          <ul className="l-list">{GUESTS.map(([Icon, title, text]) => <li key={title}><Icon size={22} strokeWidth={1.5} /><div><h3>{title}</h3><p>{text}</p></div></li>)}</ul>
        </div>
        <div className="l-host">
          <h2>What you see</h2>
          <ul className="l-list">{HOST.map(([Icon, title, text]) => <li key={title}><Icon size={22} strokeWidth={1.5} /><div><h3>{title}</h3><p>{text}</p></div></li>)}</ul>
        </div>
      </section>

      <section className="l-section">
        <h2>Ready before the cake is ordered</h2>
        <ol className="l-steps">
          <li><Gift size={24} strokeWidth={1.5} /><h3>Pick your event</h3><p>Type a name and it goes online with words that already fit.</p></li>
          <li><Images size={24} strokeWidth={1.5} /><h3>Make it yours</h3><p>Add your photos, date and venue. Turn off any part you do not need.</p></li>
          <li><Link2 size={24} strokeWidth={1.5} /><h3>Send the link</h3><p>Share it on Messenger, Viber or text. Edits show up without sending it again.</p></li>
        </ol>
      </section>

      <section className="l-section l-faq">
        <h2>Questions</h2>
        <div>
          <details>
            <summary>Is it really free? <ChevronDown size={18} /></summary>
            <p>{days ? `It is free to try for ${days} ${days === 1 ? "day" : "days"}` : "It is free to try"}, with every feature on.{paid && ' Until it is paid, guests see a "not paid" message on your invitation. A one-time payment removes it, and you will see the price inside before you decide.'}{days && paid ? " If it is not paid in time, the invitation and everything in it are deleted." : ""}</p>
          </details>
          <details><summary>My event is not on the list <ChevronDown size={18} /></summary><p>Choose "Reunion &amp; other events" and type any name you like. Every heading and section can be renamed.</p></details>
          <details><summary>I picked the wrong event <ChevronDown size={18} /></summary><p>Change it in Settings. Your names, date, venue and photos stay.</p></details>
          <details><summary>Do guests need an app or an account? <ChevronDown size={18} /></summary><p>No. The link opens in any phone's browser and they reply right there.</p></details>
          <details><summary>Can I use my own photos and music? <ChevronDown size={18} /></summary><p>Yes. The pictures in the samples were made with AI and are only there until you add yours.</p></details>
        </div>
      </section>

      <footer className="l-foot">
        <h2>Who are we celebrating?</h2>
        <a className="l-button" href="/create">Create yours free <ArrowRight size={17} /></a>
        <p>Already have an invitation? <a href="/login">Sign in</a></p>
      </footer>
    </div>
  );
}
