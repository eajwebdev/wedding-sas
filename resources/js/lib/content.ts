import { createContext, useContext } from "react";
import type { Offer, Trial } from "./trial";
import type starter from "../../content/starter.json";
import { eventOf } from "./events";

/** Everything a customer can edit. The shape comes from resources/content/starter.json, which Laravel also validates against. */
type Base = typeof starter;
export type Account = { label: string; name: string; number: string };
export type Content = Omit<Base, "gifts"> & { gifts: Omit<Base["gifts"], "accounts"> & { accounts: Account[] } };
export type Theme = Content["theme"];
export type ContentPhoto = Content["photos"][number];
export type SectionId = "story" | "promise" | "details" | "countdown" | "program" | "motif" | "gallery" | "gifts" | "notes" | "rsvp" | "people" | "facts";

/** What Laravel puts in the page (InvitationController::page). */
export type PageData = { content: Content; slug: string; sample: boolean; trial?: Trial | null; offer?: Offer | null };

export type Invitation = PageData & {
  preview: boolean;          // shown inside the dashboard
  startsAt: number | null;   // when it starts; null while the date is undecided
  endsAt: number | null;     // replies close a day after it starts
  dateText: string;
  timeText: string;
  venueName: string;
  nameTag: "h1" | "p";     // the big names: the page's title, except on a sample, which has one of its own (views/about.blade.php)
};

const InvitationContext = createContext<Invitation | null>(null);
export const InvitationProvider = InvitationContext.Provider;
export function useInvitation() {
  const value = useContext(InvitationContext);
  if (!value) throw new Error("useInvitation needs an InvitationProvider");
  return value;
}

/** How far `timeZone` is ahead of UTC at that moment, in milliseconds. */
function zoneOffset(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - at;
}

/** "2026-12-26T15:00" on a clock in `timeZone` → the actual moment. */
function zonedTime(local: string, timeZone: string) {
  const wall = Date.parse(`${local}Z`);
  if (Number.isNaN(wall)) return null;
  try {
    const guess = wall - zoneOffset(wall, timeZone);
    return wall - zoneOffset(guess, timeZone); // again, in case the clocks change that day
  } catch { return wall; }
}

export function buildInvitation(data: PageData, preview: boolean): Invitation {
  const { date, venue, text } = data.content;
  const startsAt = date.local ? zonedTime(date.local, date.timezone) : null;
  const wall = Date.parse(`${date.local}Z`);
  const show = (options: Intl.DateTimeFormatOptions) => (Number.isNaN(wall) ? "" : new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(wall));
  return {
    ...data, preview, startsAt,
    endsAt: startsAt === null ? null : startsAt + 86400000,
    dateText: date.display || show({ weekday: "long", month: "long", day: "numeric", year: "numeric" }) || text.detailsTba,
    timeText: date.timeDisplay || show({ hour: "numeric", minute: "2-digit" }),
    venueName: venue.name || venue.ceremony || venue.reception,
    nameTag: document.getElementById("about") ? "p" : "h1",
  };
}

export const mapPlace = (i: Invitation) => [i.venueName, i.content.venue.address].filter(Boolean).join(", ");

/** The moving background crossfades between photos, so it always needs two. */
export function backdropPhotos(photos: ContentPhoto[], event: string) {
  const list = photos.filter((p) => p.backdrop);
  if (!list.length) list.push({ src: eventOf(event).image, label: "", width: 1536, height: 1024, x: 0.35, y: 0.5, backdrop: true, gallery: true });
  return list.length === 1 ? [list[0], list[0]] : list;
}

/** The 360° ring is built for six or more panels (`atLeast`); a smaller set goes around again. */
export function galleryPhotos(photos: ContentPhoto[], names: string, atLeast = 0) {
  const list = photos.filter((p) => p.gallery).map((p) => ({ src: p.src, label: p.label, alt: p.label ? `${names}: ${p.label}` : `Photo of ${names}`, focus: `${p.x * 100}% ${p.y * 100}%` }));
  const out = [...list];
  while (list.length && out.length < atLeast) out.push(...list);
  return out;
}
