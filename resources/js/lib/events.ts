import events from "../../content/events.json";
import type { Content, Theme } from "./content";

/** One kind of event, from resources/content/events.json (Laravel reads the same file). */
export type EventSpec = {
  label: string; noun: string; pitch: string; features: string[];
  names: [string, string | null]; second: "required" | "optional" | "none";
  age: { label: string; placeholder: string; hero: string } | null;
  title: string; calendar: string; slug: string; slugEnd: string; host: string;
  venues: [string, string] | null; people: string; facts: string; motif: string; image: string;
  theme: Theme; style: Partial<Content["style"]>;
};
export const EVENTS = events as unknown as Record<string, EventSpec>;
export const EVENT_IDS = Object.keys(EVENTS);
export const eventOf = (id: string | undefined | null) => EVENTS[id ?? ""] ?? EVENTS.wedding;

/** "Chela & Maria", or just "Sofia" where one person (or one event name) is celebrated. */
export const fullName = (n: { first: string; second: string }) => (n.second ? `${n.first} & ${n.second}` : n.first);
/** "Chela & Maria's Wedding" (`kind` calendar) or "Chela & Maria | Our Wedding" (`kind` title). */
export const eventHeading = (c: Content, kind: "title" | "calendar") => eventOf(c.event)[kind].replace("{names}", fullName(c.names));

/** The AI-made pictures shown until people add their own. */
export const isSamplePhoto = (src: string) => src.startsWith("/images/starter/") || src.startsWith("/images/events/");
