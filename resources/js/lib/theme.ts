import type { Content, Theme } from "./content";
import { EVENTS } from "./events";

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
/** `amount` of b blended into a. */
export const mix = (a: string, b: string, amount: number) => { const x = channels(a), y = channels(b); return toHex(x.map((v, i) => v + (y[i] - v) * amount)); };
const rgb = (hex: string) => channels(hex).join(",");

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const isLight = (hex: string) => luminance(hex) > 0.3;
/** WCAG contrast, 1–21. Body text needs about 4.5 to be easy to read. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The couple pick eight colors; every other shade on the page is worked out from them. */
export function themeVars(t: Theme): Record<string, string> {
  const lightPaper = isLight(t.paper);
  const field = lightPaper ? mix(t.paper, "#ffffff", 0.8) : mix(t.paper, "#ffffff", 0.08);
  const goldInk = lightPaper ? mix(t.accentDeep, "#000000", 0.14) : t.accentLight;
  const warm = mix(t.text, t.accentLight, 0.16);
  const edge = mix(t.accent, t.accentDeep, 0.5);
  const shine = mix(t.accentLight, "#ffffff", 0.35);
  return {
    "--bg": t.background, "--bg-rgb": rgb(t.background),
    "--panel-rgb": rgb(mix(t.background, t.text, 0.035)),
    "--text": t.text, "--text-rgb": rgb(t.text),
    "--text-soft": mix(warm, t.background, 0.06), "--text-mute": mix(warm, t.background, 0.17),
    "--gold": t.accent, "--gold-rgb": rgb(t.accent),
    "--gold-hi": t.accentLight, "--hi-rgb": rgb(t.accentLight),
    "--gold-deep": t.accentDeep, "--deep-rgb": rgb(t.accentDeep),
    "--gold-ink": goldInk,
    "--on-hi": contrast(t.accentLight, "#14100a") > contrast(t.accentLight, "#ffffff") ? "#14100a" : "#ffffff",
    "--btn-a": mix(t.accent, t.accentDeep, 0.25), "--btn-b": mix(t.accent, t.accentDeep, 0.8), "--btn-text": t.buttonText,
    "--paper": t.paper, "--paper-hi": mix(t.paper, "#ffffff", lightPaper ? 0.5 : 0.04), "--paper-lo": mix(t.paper, t.accent, 0.14),
    "--paper-tint": mix(t.paper, t.accent, 0.12), "--paper-line": mix(t.paper, t.accentDeep, 0.32),
    "--field": field, "--field-rgb": rgb(field),
    "--ink": t.ink, "--ink-soft": mix(t.ink, t.paper, 0.28),
    "--foil": `linear-gradient(100deg,${edge} 0%,${t.accentLight} 20%,${t.accent} 38%,${shine} 50%,${t.accentDeep} 66%,${t.accentLight} 84%,${edge} 100%)`,
    "--foil-dark": lightPaper
      ? `linear-gradient(100deg,${mix(t.accentDeep, "#000000", 0.22)},${t.accent} 30%,${t.accentDeep} 50%,${t.accent} 70%,${mix(t.accentDeep, "#000000", 0.22)})`
      : `linear-gradient(100deg,${edge},${t.accentLight} 30%,${t.accent} 50%,${t.accentLight} 70%,${edge})`,
    "--font-serif": `'${t.serif}'`, "--font-sans": `'${t.sans}'`, "--font-script": `'${t.script}'`,
  };
}

// Weights each Google font really has: asking for a missing one makes the whole request fail.
const FONT_SPECS: Record<string, string> = {
  "Cormorant Garamond": "ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500;1,600",
  "Playfair Display": "ital,wght@0,400;0,500;0,600;1,400;1,500;1,600",
  "EB Garamond": "ital,wght@0,400;0,500;0,600;1,400;1,500;1,600",
  "Lora": "ital,wght@0,400;0,500;0,600;1,400;1,500;1,600",
  "Bodoni Moda": "ital,wght@0,400;0,500;0,600;1,400;1,500;1,600",
  "Cinzel": "wght@400;500;600",
  "Dancing Script": "wght@400;500;600",
  "Tangerine": "wght@400;700",
  "Cinzel Decorative": "wght@400;700",
  "Cormorant Upright": "wght@300;400;500;600",
  "Elsie Swash Caps": "wght@400;900", // the initials in the logo
};
const SANS_SPEC = "wght@300;400;500;600;700";
const singleWeight = ["Marcellus", "Italiana", "Great Vibes", "Parisienne", "Alex Brush", "Allura", "Pinyon Script", "Sacramento", "Prata", "Gilda Display", "Italianno", "Petit Formal Script", "Monsieur La Doulaise", "Rouge Script", "Pacifico"];

const fontSheets = new Map<string, Promise<void>>();
/** Loads Google fonts once each. One link per font, so a problem with one can't take the others down. Resolves when the browser knows them. */
export function loadFonts(names: string[]) {
  for (const name of names) {
    if (fontSheets.has(name)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    const spec = FONT_SPECS[name] ?? (singleWeight.includes(name) ? "" : SANS_SPEC);
    link.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, "+")}${spec ? `:${spec}` : ""}&display=swap`;
    fontSheets.set(name, new Promise((resolve) => { link.onload = link.onerror = () => resolve(); }));
    document.head.appendChild(link);
  }
  return Promise.all(names.map((name) => fontSheets.get(name)));
}

export function applyTheme(t: Theme, fallbackPhoto: string) {
  loadFonts([t.serif, t.sans, t.script]);
  const root = document.documentElement.style;
  Object.entries(themeVars(t)).forEach(([k, v]) => root.setProperty(k, v));
  root.setProperty("--fallback-photo", `url("${fallbackPhoto}")`);
  root.setProperty("color-scheme", isLight(t.background) ? "light" : "dark");
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", t.background);
}

type Colors = Omit<Theme, "serif" | "sans" | "script">;
/** One-tap palettes. On light backgrounds the "light accent" is a deeper tone, because small headings use it. */
export const PALETTES: { name: string; colors: Colors }[] = [
  { name: "Champagne night", colors: { background: "#070d12", text: "#ffffff", accent: "#d6b26e", accentLight: "#f3dca6", accentDeep: "#9c7a3e", paper: "#faf6ee", ink: "#1d272b", buttonText: "#ffffff" } },
  { name: "Royal blue", colors: { background: "#0a1430", text: "#ffffff", accent: "#d4af5a", accentLight: "#f4dea0", accentDeep: "#8f6d2a", paper: "#f6f7fc", ink: "#14245e", buttonText: "#ffffff" } },
  { name: "Emerald", colors: { background: "#06201a", text: "#fbfdf9", accent: "#cfa85c", accentLight: "#f0dba2", accentDeep: "#8c6b2d", paper: "#f7f8f1", ink: "#0f3a2f", buttonText: "#ffffff" } },
  { name: "Burgundy", colors: { background: "#22070f", text: "#fff9f7", accent: "#d19a86", accentLight: "#f6d3c4", accentDeep: "#94483f", paper: "#fdf5f1", ink: "#4a1220", buttonText: "#ffffff" } },
  { name: "Plum & silver", colors: { background: "#180f24", text: "#fcfaff", accent: "#b3a5cf", accentLight: "#e2d9f3", accentDeep: "#6d5a93", paper: "#f8f6fc", ink: "#2d1f45", buttonText: "#ffffff" } },
  { name: "Terracotta", colors: { background: "#22120c", text: "#fffaf5", accent: "#d98b62", accentLight: "#fbcfae", accentDeep: "#9c4f2c", paper: "#fdf6ef", ink: "#43210f", buttonText: "#ffffff" } },
  { name: "Sage garden", colors: { background: "#eef2ea", text: "#24352a", accent: "#7f9a78", accentLight: "#4c6a4c", accentDeep: "#46634a", paper: "#fdfefb", ink: "#24352a", buttonText: "#ffffff" } },
  { name: "Blush", colors: { background: "#faeeec", text: "#4a2730", accent: "#c98590", accentLight: "#964a5a", accentDeep: "#8f4354", paper: "#fffcfb", ink: "#4a2730", buttonText: "#ffffff" } },
  { name: "Dusty blue", colors: { background: "#eaf0f5", text: "#1f3346", accent: "#7c9bb5", accentLight: "#3f6280", accentDeep: "#3d5f7c", paper: "#fdfeff", ink: "#1f3346", buttonText: "#ffffff" } },
  { name: "Black & white", colors: { background: "#0c0c0c", text: "#ffffff", accent: "#c9c9c9", accentLight: "#f2f2f2", accentDeep: "#5c5c5c", paper: "#ffffff", ink: "#111111", buttonText: "#ffffff" } },
  { name: "Navy & rose gold", colors: { background: "#0b1626", text: "#fffaf8", accent: "#d8a08f", accentLight: "#f7d7cb", accentDeep: "#9a5c4e", paper: "#fdf7f4", ink: "#1b2a41", buttonText: "#ffffff" } },
  { name: "Ocean teal", colors: { background: "#04222a", text: "#f7fdfd", accent: "#6fb7b7", accentLight: "#c3ebe6", accentDeep: "#2f7377", paper: "#f5fbfa", ink: "#0c3a42", buttonText: "#ffffff" } },
  { name: "Forest & copper", colors: { background: "#101c14", text: "#fbfaf4", accent: "#c98d5c", accentLight: "#f2cda8", accentDeep: "#8a5427", paper: "#faf7ef", ink: "#22372a", buttonText: "#ffffff" } },
  { name: "Mocha", colors: { background: "#1f1611", text: "#fdf8f2", accent: "#c7a17a", accentLight: "#ecd5b8", accentDeep: "#82603f", paper: "#fbf6ef", ink: "#3b2a1f", buttonText: "#ffffff" } },
  { name: "Wine & gold", colors: { background: "#2a0a16", text: "#fffaf5", accent: "#d9b364", accentLight: "#f6dfa6", accentDeep: "#8f6a26", paper: "#fdf8ef", ink: "#4b1226", buttonText: "#ffffff" } },
  { name: "Ivory & gold", colors: { background: "#f8f3e8", text: "#3a3020", accent: "#b8924a", accentLight: "#7a5a1e", accentDeep: "#7d5c20", paper: "#fffdf8", ink: "#3a3020", buttonText: "#ffffff" } },
  { name: "Lavender", colors: { background: "#f1eef8", text: "#352b4a", accent: "#9b87c2", accentLight: "#65508f", accentDeep: "#64508c", paper: "#fefdff", ink: "#352b4a", buttonText: "#ffffff" } },
  { name: "Peach", colors: { background: "#fdf0e6", text: "#4f2e20", accent: "#dc9069", accentLight: "#98492a", accentDeep: "#98492a", paper: "#fffdfa", ink: "#4f2e20", buttonText: "#ffffff" } },
];

type Fonts = Pick<Theme, "serif" | "sans" | "script">;
/** The design every kind of event starts with, offered to all of them. */
const EVENT_DESIGNS = Object.entries(EVENTS).filter(([id]) => id !== "wedding");
const DESIGN_NAMES: Record<string, string> = {
  debut: "Rose gold ballroom", birthday: "Garden lights", kids: "Balloon sky", christening: "White dove", anniversary: "Golden years",
  graduation: "Caps & gold", babyshower: "Pastel clouds", party: "Lantern night",
};
PALETTES.push(...EVENT_DESIGNS.map(([id, e]) => {
  const { serif: _serif, sans: _sans, script: _script, ...colors } = e.theme;
  return { name: DESIGN_NAMES[id], colors };
}));

/** One-tap designs: a palette, fonts and only the style choices that differ from the starter's. */
export const LOOKS: { name: string; palette: string; fonts: Fonts; style: Partial<Content["style"]>; event?: string }[] = [
  ...EVENT_DESIGNS.map(([id, e]) => ({ name: DESIGN_NAMES[id], palette: DESIGN_NAMES[id], fonts: { serif: e.theme.serif, sans: e.theme.sans, script: e.theme.script }, style: e.style, event: id })),
  { name: "Golden night", palette: "Champagne night", fonts: { serif: "Cormorant Garamond", sans: "Manrope", script: "Great Vibes" }, style: {} },
  { name: "Garden romance", palette: "Sage garden", fonts: { serif: "Playfair Display", sans: "Jost", script: "Parisienne" }, style: { frame: "laurel", letters: "title", falling: "petals", paper: "arch", cards: "solid", motion: "fade", gallery: "line" } },
  { name: "Black tie", palette: "Black & white", fonts: { serif: "Bodoni Moda", sans: "Montserrat", script: "Pinyon Script" }, style: { frame: "ring", letters: "title", names: "capitals", look: "mono", corners: "square", cards: "outline", paper: "plain", countdown: "plain", motion: "fade", gallery: "grid" } },
  { name: "Royal ballroom", palette: "Royal blue", fonts: { serif: "Cinzel", sans: "Raleway", script: "Great Vibes" }, style: { names: "capitals", falling: "stars", paper: "notched", corners: "soft", countdown: "circles", gallery: "cube" } },
  { name: "Cherry blossom", palette: "Blush", fonts: { serif: "Cormorant Upright", sans: "Quicksand", script: "Allura" }, style: { frame: "laurel", letters: "script", names: "script", falling: "sakura", paper: "arch", countdown: "circles", gallery: "swipe", align: "center" } },
  { name: "Beach sunset", palette: "Ocean teal", fonts: { serif: "Marcellus", sans: "Outfit", script: "Sacramento" }, style: { frame: "ring", letters: "script", names: "script", look: "warm", shade: "bright", countdown: "plain", motion: "slide", gallery: "slides" } },
  { name: "Rustic autumn", palette: "Forest & copper", fonts: { serif: "Lora", sans: "Nunito Sans", script: "Dancing Script" }, style: { frame: "laurel", letters: "title", falling: "leaves", look: "warm", corners: "soft", cards: "solid", paper: "plain", gallery: "toss" } },
  { name: "Vintage film", palette: "Mocha", fonts: { serif: "Prata", sans: "Josefin Sans", script: "Rouge Script" }, style: { frame: "none", letters: "script", look: "film", shade: "bright", corners: "square", paper: "notched", cards: "outline", align: "center", gallery: "film", motion: "fade" } },
  { name: "Winter white", palette: "Dusty blue", fonts: { serif: "Gilda Display", sans: "Raleway", script: "Alex Brush" }, style: { frame: "ring", letters: "title", falling: "snow", look: "cool", countdown: "circles", align: "center", motion: "fade", gallery: "flip" } },
  { name: "Grand celebration", palette: "Wine & gold", fonts: { serif: "Cinzel Decorative", sans: "Poppins", script: "Monsieur La Doulaise" }, style: { falling: "confetti", paper: "notched", cards: "solid", motion: "zoom", gallery: "fan" } },
];
