import { useEffect, useRef } from "react";
import type { Theme } from "@/lib/content";

type Draw = (ctx: CanvasRenderingContext2D, size: number) => void;

const petal: Draw = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.95, -s * 0.7, s * 0.8, s * 0.55, 0, s);
  ctx.bezierCurveTo(-s * 0.8, s * 0.55, -s * 0.95, -s * 0.7, 0, -s);
  ctx.fill();
};
const blossom: Draw = (ctx, s) => { // one petal with the notch cherry blossoms have
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(s * 0.9, s * 0.3, s * 0.75, -s * 0.8, s * 0.22, -s);
  ctx.lineTo(0, -s * 0.68);
  ctx.lineTo(-s * 0.22, -s);
  ctx.bezierCurveTo(-s * 0.75, -s * 0.8, -s * 0.9, s * 0.3, 0, s);
  ctx.fill();
};
const heart: Draw = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.9);
  ctx.bezierCurveTo(-s * 1.5, -s * 0.15, -s * 0.75, -s * 1.15, 0, -s * 0.4);
  ctx.bezierCurveTo(s * 0.75, -s * 1.15, s * 1.5, -s * 0.15, 0, s * 0.9);
  ctx.fill();
};
const leaf: Draw = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.2);
  ctx.quadraticCurveTo(s * 0.85, 0, 0, s * 1.2);
  ctx.quadraticCurveTo(-s * 0.85, 0, 0, -s * 1.2);
  ctx.fill();
};
const flake: Draw = (ctx, s) => { ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.fill(); };
const paper: Draw = (ctx, s) => ctx.fillRect(-s * 0.35, -s * 0.7, s * 0.7, s * 1.4);
const star: Draw = (ctx, s) => {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * 0.26 : s;
    ctx.lineTo(Math.sin((i * Math.PI) / 4) * r, -Math.cos((i * Math.PI) / 4) * r);
  }
  ctx.fill();
};

const balloon: Draw = (ctx, s) => {
  const r = s * 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.84, r, 0, 0, Math.PI * 2);
  ctx.moveTo(0, r * 0.94);
  ctx.lineTo(-r * 0.16, r * 1.18);
  ctx.lineTo(r * 0.16, r * 1.18);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,130,140,.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, r * 1.18);
  ctx.quadraticCurveTo(r * 0.4, r * 1.9, 0, r * 2.6);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.5)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.42, r * 0.14, r * 0.26, 0.5, 0, Math.PI * 2);
  ctx.fill();
};
const feather: Draw = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.7);
  ctx.quadraticCurveTo(s * 0.8, -s * 0.3, s * 0.12, s * 1.3);
  ctx.lineTo(0, s * 1.9);
  ctx.lineTo(-s * 0.12, s * 1.3);
  ctx.quadraticCurveTo(-s * 0.65, -s * 0.2, 0, -s * 1.7);
  ctx.fill();
  ctx.strokeStyle = "rgba(125,145,165,.55)"; // the quill, so white still shows on a pale page
  ctx.lineWidth = 0.8;
  ctx.stroke();
};
const bubble: Draw = (ctx, s) => {
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, s * 1.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha *= 0.3;
  ctx.fill();
  ctx.globalAlpha /= 0.3;
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.beginPath();
  ctx.arc(-s * 0.45, -s * 0.5, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
};
const cap: Draw = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(-s * 0.8, 0);
  ctx.lineTo(-s * 0.8, s * 0.75);
  ctx.quadraticCurveTo(0, s * 1.25, s * 0.8, s * 0.75);
  ctx.lineTo(s * 0.8, 0);
  ctx.fill();
  ctx.beginPath();
  [[0, -s * 0.85], [s * 1.7, 0], [0, s * 0.85], [-s * 1.7, 0]].forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffe39a";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 1.25, s * 0.25);
  ctx.lineTo(s * 1.25, s * 1.3);
  ctx.stroke();
};

type Kind = { rises?: boolean; draw: Draw; colors: (t: Theme) => string[]; speed: number; sway: number; flips: boolean; amount: number };
const KINDS: Record<string, Kind> = {
  petals: { draw: petal, colors: () => ["#c8324a", "#e0566b", "#f08a98"], speed: 34, sway: 34, flips: true, amount: 1 },
  sakura: { draw: blossom, colors: () => ["#f9c6d3", "#f4a9bd", "#fde3ea"], speed: 28, sway: 42, flips: true, amount: 1.2 },
  hearts: { draw: heart, colors: (t) => [t.accent, t.accentLight, "#e0566b"], speed: 26, sway: 22, flips: false, amount: 0.7 },
  leaves: { draw: leaf, colors: () => ["#b8672a", "#d79a3c", "#8a4a22", "#7c8a4a"], speed: 36, sway: 46, flips: true, amount: 0.9 },
  snow: { draw: flake, colors: () => ["#ffffff", "#e9f3fb"], speed: 30, sway: 18, flips: false, amount: 2 },
  confetti: { draw: paper, colors: (t) => [t.accent, t.accentLight, t.accentDeep, "#ffffff"], speed: 52, sway: 26, flips: true, amount: 1.3 },
  stars: { draw: star, colors: (t) => [t.accentLight, t.accent], speed: 16, sway: 12, flips: false, amount: 1 },
  balloons: { draw: balloon, colors: () => ["#ff7a7a", "#ffcf4a", "#7cc7f2", "#8fdcc0", "#c9a7f0"], speed: 30, sway: 20, flips: false, amount: 0.5, rises: true },
  feathers: { draw: feather, colors: () => ["#ffffff", "#f3f7fb"], speed: 22, sway: 48, flips: true, amount: 0.8 },
  bubbles: { draw: bubble, colors: () => ["#f29dbc", "#8fc0ea", "#c3a8e6"], speed: 24, sway: 24, flips: false, amount: 0.8, rises: true },
  caps: { draw: cap, colors: () => ["#101d44", "#22356e"], speed: 40, sway: 26, flips: false, amount: 0.5 },
};

/** Petals, snow and the like, drifting behind the words. They stay still for guests whose device asks for less movement. */
export default function Falling({ kind, theme }: { kind: string; theme: Theme }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    const spec = KINDS[kind];
    if (!el || !ctx || !spec) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0;
    let frame = 0;
    let last = performance.now();
    let time = 0;
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = el.clientWidth;
      height = el.clientHeight;
      el.width = width * ratio;
      el.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (still && !frame) frame = requestAnimationFrame(loop); // resizing wipes the canvas
    };
    resize();
    const watcher = new ResizeObserver(resize);
    watcher.observe(el);

    const colors = spec.colors(theme);
    const pieces = Array.from({ length: Math.round((width < 760 ? 26 : 48) * spec.amount) }, () => {
      const near = Math.random(); // nearer pieces are bigger, faster and clearer
      return { x: Math.random(), y: Math.random(), near, size: 4 + near * 8, phase: Math.random() * 6.28, turn: (Math.random() - 0.5) * 1.6, color: colors[Math.floor(Math.random() * colors.length)] };
    });
    function loop(now: number) {
      if (!ctx || !spec) return;
      frame = 0;
      const step = Math.min((now - last) / 1000, 0.05); // no jump after the tab was hidden
      last = now;
      time += step;
      ctx.clearRect(0, 0, width, height);
      for (const p of pieces) {
        p.y += ((spec.rises ? -1 : 1) * spec.speed * (0.5 + p.near) * step) / height;
        if (!spec.rises && p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        if (spec.rises && p.y < -0.1) { p.y = 1.05; p.x = Math.random(); }
        ctx.save();
        ctx.translate(p.x * width + Math.sin(time * 0.6 + p.phase) * spec.sway, p.y * height);
        ctx.rotate(spec.rises ? Math.sin(time * 0.8 + p.phase) * 0.14 : p.phase + time * p.turn); // balloons and bubbles stay upright
        if (spec.flips) ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(time * 0.9 + p.phase)));
        ctx.globalAlpha = 0.35 + p.near * 0.5;
        ctx.fillStyle = p.color;
        spec.draw(ctx, p.size);
        ctx.restore();
      }
      if (!still) frame = requestAnimationFrame(loop);
    }
    if (!frame) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); watcher.disconnect(); };
  }, [kind, theme]);
  return <canvas ref={canvas} className="falling" aria-hidden="true" />;
}
