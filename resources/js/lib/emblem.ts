import { useEffect, useState } from "react";
import type { Content } from "./content";
import { isLight, loadFonts, mix } from "./theme";

const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "";
export const monogramText = (c: Content) => c.monogram || (c.names.second ? `${initial(c.names.first)} & ${initial(c.names.second)}` : initial(c.names.first));

const FRAME = "/images/starter/monogram-frame.png";
const LETTERS = "Elsie Swash Caps";
const GOLD_ACCENT = "#d6b26e"; // the starter palette: the gold artwork is used as it is
const SIZE = 1024;

const loadFrame = () => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = FRAME;
});

function layer() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}

type Font = (px: number) => string;
type Glyph = { text: string; x: number; y: number; px: number };
const METAL = [[0, "#f7c92f"], [0.2, "#e0a011"], [0.36, "#ffe272"], [0.48, "#fff2a8"], [0.6, "#eeb41c"], [0.8, "#c98a08"], [1, "#fbd548"]] as const;

/** Two initials step down across the frame with the "&" between them; anything else is set on one line. */
function arrange(text: string, ctx: CanvasRenderingContext2D, font: Font): Glyph[] {
  // As large as the box allows, centred on the ink itself, so tails (Q, J) and accents (Ñ) stay inside the frame.
  const place = (t: string, cx: number, cy: number, width: number, height: number): Glyph => {
    ctx.font = font(100);
    const m = ctx.measureText(t);
    const px = 100 * Math.min(width / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), height / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    return { text: t, px, x: cx + ((m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2) * (px / 100), y: cy + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * (px / 100) };
  };
  const pair = text.match(/^\s*(\S{1,2})\s*&\s*(\S{1,2})\s*$/u);
  if (!pair) return [place(text, 512, 512, 560, text.trim().length <= 2 ? 340 : 260)]; // an age or one initial can stand taller
  return [place(pair[1], 404, 362, 270, 254), place("&", 512, 512, 136, 120), place(pair[2], 620, 662, 270, 254)];
}
/** One letter as polished gold: a dark rim, a bright bevel on the upper left, and a banded metal face. */
function drawGlyph(out: CanvasRenderingContext2D, g: Glyph, font: Font) {
  const put = (ctx: CanvasRenderingContext2D, dx = 0, dy = 0) => { ctx.font = font(g.px); ctx.fillText(g.text, g.x + dx, g.y + dy); };
  // Clear a thin gap around it, so letters that overlap still read as separate pieces.
  out.save();
  out.globalCompositeOperation = "destination-out";
  out.font = font(g.px);
  out.lineWidth = 22;
  out.lineJoin = "round";
  out.strokeText(g.text, g.x, g.y);
  out.restore();

  const { canvas, ctx } = layer();
  ctx.font = font(g.px);
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = ctx.fillStyle = "#8a5800";
  ctx.strokeText(g.text, g.x, g.y);
  put(ctx);
  ctx.fillStyle = "#fff3b0";
  ctx.globalCompositeOperation = "source-atop";
  put(ctx, -1.5, -1.5);

  const face = layer();
  const metal = face.ctx.createLinearGradient(g.x - g.px * 0.35, g.y - g.px * 0.75, g.x + g.px * 0.35, g.y + g.px * 0.05);
  METAL.forEach(([at, color]) => metal.addColorStop(at, color));
  face.ctx.fillStyle = metal;
  put(face.ctx);
  face.ctx.globalCompositeOperation = "destination-in"; // leaves the bevel showing along the edges
  put(face.ctx, 3, 3);
  ctx.drawImage(face.canvas, 0, 0);
  out.drawImage(canvas, 0, 0);
}

/** A plain double ring, or one dressed up: laurel branches, a crown on top, a circle of stars, or a garland of balloons. */
function drawRing(ctx: CanvasRenderingContext2D, frame: string) {
  const laurel = frame === "laurel";
  const gold = ctx.createLinearGradient(180, 120, 840, 900);
  METAL.forEach(([at, color]) => gold.addColorStop(at, color));
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = gold;
  ctx.translate(SIZE / 2, SIZE / 2);
  const gap = laurel ? 0.3 : 0;
  const star = (x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r * 0.42 : r;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fill();
  };
  const rings = { crown: [[404, 10], [380, 4]], stars: [[372, 6]], beads: [[372, 6]] }[frame] ?? [[456, 10], [430, 4]];
  rings.forEach(([radius, width]) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI / 2 + gap, Math.PI / 2 - gap + Math.PI * 2);
    ctx.stroke();
  });
  if (frame === "crown") {
    ctx.save();
    ctx.translate(0, -392);
    ctx.globalCompositeOperation = "destination-out"; // the ring stops where the crown sits
    ctx.fillRect(-150, -34, 300, 62);
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    ctx.moveTo(-138, 26);
    [[-164, -66], [-84, -14], [0, -100], [84, -14], [164, -66], [138, 26]].forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fill();
    [[-164, -76, 13], [0, -108, 11], [164, -76, 13]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  }
  for (let i = 0; frame === "stars" && i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    star(Math.cos(a) * 436, Math.sin(a) * 436, i % 2 ? 26 : 50);
  }
  for (let i = 0; frame === "beads" && i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 - Math.PI / 2, r = [54, 34, 44][i % 3];
    const x = Math.cos(a) * 438, y = Math.sin(a) * 438;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save(); // the shine that makes a circle read as a balloon
    ctx.fillStyle = "rgba(255,250,225,.75)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.36, r * 0.24, r * 0.14, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const side of laurel ? [-1, 1] : []) {
    for (let i = 0; i < 11; i++) {
      const angle = Math.PI / 2 + side * (0.1 + i * 0.125);
      for (const lean of [-1, 1]) {
        ctx.save();
        ctx.translate(Math.cos(angle) * 442, Math.sin(angle) * 442);
        ctx.rotate(angle + (side * Math.PI) / 2 + lean * 0.62);
        const length = 48 - i * 2.4;
        ctx.beginPath();
        ctx.ellipse(length * 0.62, 0, length * 0.62, length * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** The couple's initials as a gold logo on a transparent background, tinted to their own accent color. */
async function drawEmblem(text: string, theme: Content["theme"], style: Content["style"]) {
  const framed = style.frame === "ornate" ? loadFrame() : null;
  const family = style.letters === "title" ? theme.serif : style.letters === "script" ? theme.script : LETTERS;
  const weight = { title: 500, script: 400 }[style.letters] ?? 900;
  const font: Font = (px) => `${weight} ${px}px "${family}", "Playfair Display", Georgia, serif`;
  // Don't let a slow font hold up the invitation.
  await Promise.race([
    loadFonts([family]).then(() => document.fonts.load(font(100), `${text}&`)).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
  const frame = await framed;
  const { canvas, ctx } = layer();
  if (style.frame === "none") { ctx.translate(512, 512); ctx.scale(1.4, 1.4); ctx.translate(-512, -512); }
  const letters = layer();
  arrange(text, letters.ctx, font).forEach((glyph) => drawGlyph(letters.ctx, glyph, font));
  ctx.drawImage(letters.canvas, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (frame) ctx.drawImage(frame, 0, 0, SIZE, SIZE);
  else if (style.frame !== "none") drawRing(ctx, style.frame);

  if (theme.accent.toLowerCase() !== GOLD_ACCENT) {
    const shape = layer();
    shape.ctx.drawImage(canvas, 0, 0);
    ctx.globalCompositeOperation = "color"; // their hue, the gold's light and shadow
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (isLight(theme.background)) { // deeper metal, or it would fade into a pale page
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = mix(theme.accentDeep, "#ffffff", 0.25);
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(shape.canvas, 0, 0);
  }
  return canvas.toDataURL("image/png");
}
/** The couple's uploaded logo, or a monogram drawn from their initials. Empty until it is ready. */
export function useEmblem(content: Content) {
  const [src, setSrc] = useState(content.logo);
  const text = monogramText(content);
  const key = [content.logo, text, content.style.frame, content.style.letters, ...Object.values(content.theme)].join("|");
  useEffect(() => {
    if (content.logo) { setSrc(content.logo); return; }
    let current = true;
    drawEmblem(text, content.theme, content.style).then((url) => { if (current) setSrc(url); });
    return () => { current = false; };
  }, [key]);
  return src;
}
