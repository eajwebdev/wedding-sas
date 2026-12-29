import type { SectionId } from "@/lib/content";
import { eventOf } from "@/lib/events";

/** One editable value. `path` is where it lives in the content, e.g. "text.heroLabel". */
export type FieldSpec = { path: string; label: string; area?: boolean; hint?: string };
export type ItemField = { key: string; label: string; kind?: "area" | "color" | "programIcon" | "giftIcon" };
export type ListSpec = { path: string; title: string; add: string; max: number; blank: Record<string, string>; fields: ItemField[] };
/** `main`: how many of the first fields to show; the rest (labels, buttons, rare states) wait under "More wording". */
export type Group = { id: string; name: string; about: string; fields: FieldSpec[]; lists?: ListSpec[]; main?: number };

const t = (key: string, label: string, area = false, hint?: string): FieldSpec => ({ path: `text.${key}`, label, area, hint });
const title = (key: string) => t(key, "Title", true, "Start a new line where you want the break. Put *stars* around words for the decorative style.");

export const SECTION_GROUPS: Record<SectionId, Group> = {
  story: {
    id: "story", name: "Our story", about: "Full-screen chapters over your photos", fields: [],
    lists: [{
      path: "chapters", title: "Chapters", add: "Add a chapter", max: 10, blank: { eyebrow: "Our story", title: "A new\n*chapter.*", body: "" },
      fields: [{ key: "eyebrow", label: "Small line" }, { key: "title", label: "Title (new lines and *stars* work here)", kind: "area" }, { key: "body", label: "Story", kind: "area" }],
    }],
  },
  promise: { id: "promise", name: "Promise", about: "One large line on its own", fields: [t("promiseEyebrow", "Small line"), title("promiseTitle")] },
  details: {
    id: "details", name: "Invitation card", about: "Date, venue and attire on paper", main: 3,
    fields: [
      t("detailsEyebrow", "Small line"), t("detailsTitle", "Invitation line", true), t("detailsEnd", "Closing line", true),
      t("detailsWhen", "Label: date"), t("detailsVenue", "Label: one venue for both"), t("detailsCeremony", "Label: ceremony"), t("detailsReception", "Label: reception"),
      t("detailsAddress", "Label: address"), t("detailsAttire", "Label: attire"), t("detailsDirections", "Button: directions"), t("detailsCalendar", "Button: calendar"),
      t("detailsTba", "Shown while undecided"),
    ],
  },
  countdown: {
    id: "countdown", name: "Countdown", about: "Days until the event", main: 3,
    fields: [
      t("countdownEyebrow", "Small line"), title("countdownTitle"), t("countdownFoot", "Line below"),
      t("countdownDays", "Days"), t("countdownHours", "Hours"), t("countdownMinutes", "Minutes"), t("countdownSeconds", "Seconds"),
      t("countdownPendingTitle", "No date yet: title"), t("countdownPendingText", "No date yet: text"),
      t("countdownTodayTitle", "On the day: title"), t("countdownTodayText", "On the day: text"),
      t("countdownDoneTitle", "After the event: title"), t("countdownDoneText", "After the event: text"),
    ],
  },
  program: {
    id: "program", name: "Program", about: "The order of the day", fields: [t("programEyebrow", "Small line"), title("programTitle")],
    lists: [{
      path: "program", title: "Events", add: "Add an event", max: 40, blank: { time: "", title: "New event", icon: "heart" },
      fields: [{ key: "title", label: "Event" }, { key: "time", label: "Time (optional)" }, { key: "icon", label: "Icon", kind: "programIcon" }],
    }],
  },
  motif: {
    id: "motif", name: "Color motif & attire", about: "What guests should wear",
    fields: [t("motifEyebrow", "Small line"), title("motifTitle"), { path: "motif.intro", label: "Introduction", area: true }, { path: "motif.avoid", label: "What to avoid", area: true }],
    lists: [
      { path: "motif.palette", title: "Motif colors", add: "Add a color", max: 12, blank: { name: "New color", hex: "#d6b26e", note: "" }, fields: [{ key: "hex", label: "Color", kind: "color" }, { key: "name", label: "Name" }, { key: "note", label: "Note" }] },
      { path: "motif.attire", title: "Attire by role", add: "Add a role", max: 12, blank: { role: "Guests", detail: "" }, fields: [{ key: "role", label: "Who" }, { key: "detail", label: "What to wear", kind: "area" }] },
    ],
  },
  people: {
    id: "people", name: "People", about: "Named guests of honor, in groups", fields: [t("peopleEyebrow", "Small line"), title("peopleTitle")],
    lists: [{
      path: "people", title: "Groups", add: "Add a group", max: 12, blank: { title: "New group", note: "", icon: "heart", names: "" },
      fields: [{ key: "title", label: "Group name" }, { key: "names", label: "Names, one per line", kind: "area" }, { key: "note", label: "Note (optional)" }, { key: "icon", label: "Icon", kind: "programIcon" }],
    }],
  },
  facts: {
    id: "facts", name: "Quick facts", about: "Short answers in big letters", fields: [t("factsEyebrow", "Small line"), title("factsTitle")],
    lists: [{ path: "facts", title: "Facts", add: "Add a fact", max: 12, blank: { value: "", label: "" }, fields: [{ key: "value", label: "Big word or number" }, { key: "label", label: "Small label" }] }],
  },
  gallery: {
    id: "gallery", name: "Photo gallery", about: "Add the photos under Photos & music, and pick how they move under Design.", main: 2,
    fields: [t("galleryEyebrow", "Small line"), title("galleryTitle"), t("galleryMove1", "Camera move 1"), t("galleryMove2", "Camera move 2"), t("galleryMove3", "Camera move 3"), t("galleryScrollHint", "Hint while scrolling"), t("galleryDragHint", "Hint at the end"), t("galleryMore", "Button when there are more than 12 photos")],
  },
  gifts: {
    id: "gifts", name: "Gift guide", about: "Ideas and account details",
    fields: [t("giftsEyebrow", "Small line"), title("giftsTitle"), { path: "gifts.intro", label: "Introduction", area: true }, { path: "gifts.note", label: "Note at the end", area: true }],
    lists: [
      { path: "gifts.items", title: "Gift ideas", add: "Add an idea", max: 12, blank: { title: "New idea", detail: "", icon: "heart" }, fields: [{ key: "title", label: "Title" }, { key: "detail", label: "Details", kind: "area" }, { key: "icon", label: "Icon", kind: "giftIcon" }] },
      { path: "gifts.accounts", title: "Accounts (GCash, bank)", add: "Add an account", max: 10, blank: { label: "GCash", name: "", number: "" }, fields: [{ key: "label", label: "Bank or app" }, { key: "name", label: "Account name" }, { key: "number", label: "Number" }] },
    ],
  },
  notes: {
    id: "notes", name: "Guest notes", about: "Map and common questions", fields: [t("notesEyebrow", "Small line"), title("notesTitle")],
    lists: [{ path: "faq", title: "Questions", add: "Add a question", max: 30, blank: { q: "New question?", a: "" }, fields: [{ key: "q", label: "Question" }, { key: "a", label: "Answer", kind: "area" }] }],
  },
  rsvp: {
    id: "rsvp", name: "RSVP", about: "The reply form", main: 6,
    fields: [
      t("rsvpEyebrow", "Small line"), title("rsvpTitle"), t("rsvpIntro", "Introduction", true), t("rsvpDeadline", "Deadline line", false, "For example: Kindly reply by December 1"),
      t("rsvpExtra", "Your own question (optional)", false, "For example: Any food allergies? You see each answer under Guests. Leave it blank to ask nothing."),
      t("rsvpChoices", "Choices for that question, one per line (optional)", true, "Leave it blank to let guests type their answer."),
      t("rsvpName", "Label: name"), t("rsvpQuestion", "Label: attending"), t("rsvpYes", "Answer: yes"), t("rsvpNo", "Answer: no"),
      t("rsvpGuests", "Label: number of guests"), t("rsvpPhone", "Label: mobile number"), t("rsvpMessage", "Label: message"), t("rsvpMessageHint", "Hint inside the message box"),
      t("rsvpFor", "Personal link: replying for"), t("rsvpSeats", "Personal link: seats"), t("rsvpButton", "Button: send"), t("rsvpUpdateButton", "Button: update"),
      t("rsvpChange", "Button: change reply"), t("rsvpAnother", "Button: another reply"), t("rsvpFoot", "Line below the button", true),
      t("rsvpThanks", "After sending: title"), t("rsvpReceived", "After sending: received"), t("rsvpYesMessage", "After sending: attending", true), t("rsvpNoMessage", "After sending: not attending", true),
      t("rsvpClosed", "When replies are closed", true),
    ],
  },
};

/** The section's name in the words of this event: "18 Roses & Candles", "Ninongs & ninangs". */
export function sectionGroup(id: SectionId, event: string): Group {
  const g = SECTION_GROUPS[id], e = eventOf(event);
  return id === "people" ? { ...g, name: e.people } : id === "facts" ? { ...g, name: e.facts } : id === "motif" ? { ...g, name: e.motif } : g;
}

export const OPENING: Group = {
  id: "home", name: "Opening & first screen", about: "What guests see before they scroll", main: 4,
  fields: [
    t("heroEyebrow", "First screen: small line"), t("heroLabel", "First screen: above your names"), t("heroQuote", "First screen: quote", true), t("gateButton", "Opening: button"),
    t("gateEyebrow", "Opening: small line"), t("gateGreeting", "Opening: greeting before the guest's name"), t("gateSub", "Opening: line below your names"), t("gateLoading", "Opening: while loading"), t("gateHint", "Opening: hint"),
    t("heroScroll", "First screen: scroll cue"),
  ],
};
export const CLOSING: Group = {
  id: "closing", name: "Closing & footer", about: "The last screen", main: 3,
  fields: [
    t("closingEyebrow", "Small line"), title("closingTitle"), t("footerLeft", "Footer text"), t("closingHint", "Below the hashtag"), t("closingCopied", "After copying the hashtag"),
    t("footerCreditLabel", "Credit: label", false, "For example: Photos"), t("footerCreditName", "Credit: name"), t("footerCreditUrl", "Credit: link", false, "Starts with https://"),
  ],
};
