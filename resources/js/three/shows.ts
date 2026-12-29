import * as THREE from "three";
import type { Theme } from "@/lib/content";

/**
 * The 3D shows (`style.three`), one made for each kind of event. A builder puts its objects in `root` once and returns what moves
 * them every frame. Sizes are in world units: the screen is 2 × `hh` tall and 2 × `w` wide where z is 0, so `w` is about 1.8 on
 * a phone and 6 on a laptop. Objects keep to the sides and the top, because the words are in the middle.
 */
export type Frame = { t: number; p: number; w: number; hh: number }; // seconds, page scroll 0–1, half width, half height
export type Setup = { root: THREE.Group; theme: Theme; phone: boolean; title: string };
type Build = (s: Setup) => (f: Frame) => void;

const TAU = Math.PI * 2;
const { sin, cos, max, min, round } = Math;
const wrap = (v: number, span: number) => ((v % span) + span) % span;
/** 0 to 1, always the same for the same number. */
const rnd = (i: number, salt = 0) => { const x = sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };

type Vec = [number, number, number];
function put(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Vec = [0, 0, 0], size: Vec | number = 1, turn: Vec = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  if (typeof size === "number") mesh.scale.setScalar(size); else mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  parent.add(mesh);
  return mesh;
}
const group = (parent: THREE.Object3D) => { const g = new THREE.Group(); parent.add(g); return g; };
const metal = (color: THREE.ColorRepresentation, roughness = 0.22) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.5 });
const soft = (color: THREE.ColorRepresentation, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
const shiny = (color: THREE.ColorRepresentation) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });

/** A picture drawn once on a small canvas. */
function drawn(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const glow = () => drawn(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const light = (map: THREE.Texture, color: THREE.ColorRepresentation, opacity = 1) => new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.5, 0.1, -0.95, 1.1, 0, 0.45); s.bezierCurveTo(0.95, 1.1, 1.5, 0.1, 0, -0.9);
  return new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.16, bevelSegments: 5, curveSegments: 14 }).center();
}
function star(points = 5, inner = 0.5) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) { const a = (i / points) * Math.PI + Math.PI / 2, r = i % 2 ? inner : 1; s[i ? "lineTo" : "moveTo"](cos(a) * r, sin(a) * r); }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 4 }).center();
}
const balloonShape = () => new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => {
  const a = (i / 24) * Math.PI, y = -cos(a);
  return new THREE.Vector2(sin(a) * (y < 0 ? 1 - 0.2 * y * y : 1) * 0.84 + (i === 0 ? 0.02 : 0), y * (y < 0 ? 1.14 : 0.96));
}), 28);
/** Fine dust that hangs in the air; `add` for dark pages, where it shines. */
function dust(root: THREE.Object3D, count: number, color: string, add: boolean) {
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) at.set([(rnd(i) - 0.5) * 2, (rnd(i, 1) - 0.5) * 2, rnd(i, 2) * -5], i * 3);
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: glow(), color, size: 0.13, transparent: true, opacity: 0.8, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  points.frustumCulled = false;
  root.add(points);
  return ({ t, p, w, hh }: Frame) => { points.scale.set(w * 1.5, hh * 1.7, 1); points.position.y = sin(t * 0.12) * 0.4 + p * 1.5; points.rotation.z = sin(t * 0.07) * 0.06; };
}

/* ---------- Debut: a crystal chandelier with eighteen candles, lit as people scroll ---------- */
const chandelier: Build = ({ root, theme, phone }) => {
  const gold = metal(theme.accent), crystal = new THREE.MeshStandardMaterial({ color: "#fff4f0", roughness: 0.04, metalness: 0.35, envMapIntensity: 2.6, transparent: true, opacity: 0.82, flatShading: true });
  const wax = soft("#fff3e6"), flameMap = glow(), flame = light(flameMap, "#ffc46b"), core = light(flameMap, "#fff0c8");
  const drop = new THREE.OctahedronGeometry(0.075), bead = new THREE.SphereGeometry(0.034, 8, 6);
  const tiers = [[1.75, 0, 44], [1.18, 0.62, 30], [0.62, 1.12, 16]] as const;
  const make = (x: number) => {
    const hang = group(root), body = group(hang), flames: THREE.Sprite[] = [];
    put(body, new THREE.CylinderGeometry(0.035, 0.035, 9), gold, [0, 5.4, 0]);
    put(body, new THREE.LatheGeometry([[0, -0.62], [0.1, -0.55], [0.2, -0.35], [0.08, -0.1], [0.13, 0.2], [0.07, 0.5], [0.16, 0.8], [0.06, 1.2], [0.2, 1.4], [0.02, 1.6]].map(([r, y]) => new THREE.Vector2(r, y)), 20), gold);
    put(body, new THREE.IcosahedronGeometry(0.2, 0), crystal, [0, -0.82, 0]);
    const drops: THREE.Matrix4[] = [], beads: THREE.Matrix4[] = [], q = new THREE.Quaternion();
    tiers.forEach(([r, y, n], tier) => {
      put(body, new THREE.TorusGeometry(r, 0.035, 8, 72), gold, [0, y, 0], 1, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, long = 1.7 + (i % 2) * 0.9;
        drops.push(new THREE.Matrix4().compose(new THREE.Vector3(cos(a) * r, y - 0.09 - long * 0.075, sin(a) * r), q, new THREE.Vector3(0.8, long, 0.8)));
      }
      // Strings of beads down from the tier above
      const [r2, y2] = tiers[tier + 1] ?? [0.1, 1.55];
      for (let i = 0; i < 12; i++) for (let k = 0; k <= 9; k++) {
        const a = (i / 12) * TAU, u = k / 9, rr = r2 + (r - r2) * u;
        beads.push(new THREE.Matrix4().makeTranslation(cos(a) * rr, y2 + (y - y2) * u - sin(u * Math.PI) * 0.2, sin(a) * rr));
      }
    });
    for (const [geometry, list] of [[drop, drops], [bead, beads]] as const) { const m = new THREE.InstancedMesh(geometry, crystal, list.length); list.forEach((x2, i) => m.setMatrixAt(i, x2)); body.add(m); }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU, at: Vec = [cos(a) * 1.75, 0, sin(a) * 1.75];
      put(body, new THREE.ConeGeometry(0.1, 0.09, 12), gold, [at[0], 0.06, at[2]], 1, [Math.PI, 0, 0]);
      put(body, new THREE.CylinderGeometry(0.036, 0.04, 0.3, 10), wax, [at[0], 0.24, at[2]]);
      for (const [m, s] of [[flame, 0.62], [core, 0.2]] as const) { const f = new THREE.Sprite(m); f.position.set(at[0], 0.47, at[2]); f.scale.setScalar(s); body.add(f); flames.push(f); }
    }
    return { hang, body, flames, x };
  };
  const all = phone ? [make(-0.74), make(0.74)] : [make(-0.7), make(0.7)];
  const air = dust(root, phone ? 40 : 90, theme.accentLight, true);
  return (f) => {
    air(f);
    all.forEach(({ hang, body, flames, x }, i) => {
      hang.scale.setScalar(phone ? 0.36 : min(0.92, f.w / 6.2));
      hang.position.set(x * f.w, f.hh * (phone ? 0.7 : 0.5) - f.p * 0.5, phone ? -1 : 0);
      hang.rotation.set(0.16 + sin(f.t * 0.5 + i) * 0.015, 0, sin(f.t * 0.7 + i * 2) * 0.025);
      body.rotation.y = f.t * 0.13 * (i ? -1 : 1) + f.p * 5;
      flames.forEach((s, k) => { const n = k >> 1, lit = min(1, max(0, f.p * 24 + 6 - n)); s.scale.setScalar((k % 2 ? 0.2 : 0.62) * lit * (1 + sin(f.t * 9 + n * 2.3) * 0.09) + 0.0001); });
    });
  };
};

/* ---------- Birthday: a mirror ball, its lights on the walls, and presents ---------- */
const disco: Build = ({ root, theme, phone }) => {
  const hang = group(root), ball = group(hang);
  put(hang, new THREE.CylinderGeometry(0.015, 0.015, 8), metal("#cfd6da"), [0, 5, 0]);
  put(hang, new THREE.CylinderGeometry(0.13, 0.17, 0.16, 20), metal("#cfd6da"), [0, 1.04, 0]);
  put(ball, new THREE.SphereGeometry(0.985, 32, 20), soft("#1b2226", 0.5));
  const rows = 22, tiles: [THREE.Matrix4, THREE.Color][] = [], dummy = new THREE.Object3D();
  const tints = ["#ffffff", "#ffffff", "#ffffff", theme.accentLight, "#bfe9f0", "#ffd0dd"];
  for (let r = 0; r < rows; r++) {
    const lat = ((r + 0.5) / rows - 0.5) * Math.PI, n = max(4, round((TAU * cos(lat)) / 0.143));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      dummy.position.set(cos(lat) * cos(a), sin(lat), cos(lat) * sin(a));
      dummy.lookAt(dummy.position.clone().multiplyScalar(2));
      dummy.rotateX((rnd(tiles.length) - 0.5) * 0.09); dummy.rotateY((rnd(tiles.length, 1) - 0.5) * 0.09); // hand-glued: never quite even
      dummy.updateMatrix();
      tiles.push([dummy.matrix.clone(), new THREE.Color(tints[Math.floor(rnd(tiles.length, 2) * tints.length)])]);
    }
  }
  const mirror = new THREE.InstancedMesh(new THREE.BoxGeometry(0.128, 0.128, 0.02), new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.06, envMapIntensity: 2.4 }), tiles.length);
  tiles.forEach(([m, c], i) => { mirror.setMatrixAt(i, m); mirror.setColorAt(i, c); });
  ball.add(mirror);
  // The spots it throws around the room
  const count = phone ? 46 : 90, at = new Float32Array(count * 3), tint = new Float32Array(count * 3);
  const spots = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3)).setAttribute("color", new THREE.BufferAttribute(tint, 3)),
    new THREE.PointsMaterial({ map: glow(), size: 0.62, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  spots.frustumCulled = false;
  root.add(spots);
  const hues = [theme.accent, theme.accentLight, "#4fd0d6", "#ff8fae"].map((c) => new THREE.Color(c));
  // Presents
  const box = new THREE.BoxGeometry(1, 1, 1), loop = new THREE.TorusGeometry(0.17, 0.05, 8, 20), wraps = [["#e8604c", "#ffe3a6"], ["#2ba6a6", "#fff3d8"], [theme.accent, "#fffaf0"], ["#f3c6d2", "#c23b5e"]];
  const gifts = (phone ? [[0.78, -0.62, 0.36], [-0.86, -0.1, 0.28]] : [[-0.86, 0.42, 0.62], [0.88, -0.5, 0.74], [-0.78, -0.62, 0.5], [0.52, -0.86, 0.4]]).map(([x, y, s], i) => {
    const g = group(root), paper = shiny(wraps[i][0]), ribbon = shiny(wraps[i][1]);
    put(g, box, paper, [0, -0.06, 0], [1, 0.86, 1]); put(g, box, paper, [0, 0.42, 0], [1.1, 0.22, 1.1]);
    put(g, box, ribbon, [0, 0.05, 0], [0.18, 1.1, 1.13]); put(g, box, ribbon, [0, 0.05, 0], [1.13, 1.1, 0.18]);
    put(g, loop, ribbon, [-0.17, 0.72, 0], [1.2, 0.85, 1], [0, 0, 0.5]); put(g, loop, ribbon, [0.17, 0.72, 0], [1.2, 0.85, 1], [0, 0, -0.5]);
    return { g, x, y, s };
  });
  return ({ t, p, w, hh }) => {
    hang.scale.setScalar(phone ? 0.4 : min(0.9, w / 6.4));
    hang.position.set(w * (phone ? 0.78 : 0.86), hh * (phone ? 0.78 : 0.6) + sin(t * 0.5) * 0.05, -0.5);
    ball.rotation.y = t * 0.32 + p * 9;
    for (let i = 0; i < count; i++) {
      const a = rnd(i) * TAU + t * 0.22 + p * 5, v = rnd(i, 1) * 2 - 1, front = max(0, cos(a)), c = hues[i % 4];
      at.set([sin(a) * w * 1.7, v * hh * 1.5, -3.5], i * 3);
      tint.set([c.r * front, c.g * front, c.b * front].map((k) => k * 0.62), i * 3);
    }
    spots.geometry.attributes.position.needsUpdate = spots.geometry.attributes.color.needsUpdate = true;
    gifts.forEach(({ g, x, y, s }, i) => { g.scale.setScalar(s); g.position.set(x * w, y * hh + sin(t * 0.8 + i * 2) * 0.16 + sin(p * 9 + i) * 0.3, -0.6); g.rotation.set(0.4 + sin(t * 0.5 + i) * 0.2, t * 0.35 + i + p * 6, sin(t * 0.4 + i) * 0.2); });
  };
};

/* ---------- Kiddie party: a toy plane pulling the child's name, and balloons ---------- */
const plane: Build = ({ root, phone, title }) => {
  const red = shiny("#ff6b6b"), yellow = shiny("#ffc93c"), blue = shiny("#4aa8f0"), white = shiny("#ffffff"), dark = soft("#33415c", 0.5);
  const toy = group(root); // its nose points to +z
  const round = new THREE.SphereGeometry(1, 28, 20), wing = new THREE.CapsuleGeometry(0.3, 2.3, 6, 18);
  put(toy, round, red, [0, 0, 0], [0.46, 0.46, 1.05]);
  put(toy, round, yellow, [0, 0, 0.72], [0.37, 0.37, 0.42]);
  put(toy, wing, yellow, [0, -0.16, 0.12], [0.24, 1, 1.05], [0, 0, Math.PI / 2]);
  put(toy, wing, blue, [0, 0.72, 0.12], [0.2, 0.92, 0.95], [0, 0, Math.PI / 2]);
  for (const x of [-0.85, 0.85]) put(toy, new THREE.CylinderGeometry(0.035, 0.035, 0.86), white, [x, 0.28, 0.12]);
  put(toy, wing, blue, [0, 0.1, -0.92], [0.13, 0.4, 0.55], [0, 0, Math.PI / 2]);
  put(toy, round, yellow, [0, 0.38, -0.94], [0.06, 0.36, 0.25]);
  for (const x of [-0.3, 0.3]) put(toy, new THREE.TorusGeometry(0.12, 0.07, 10, 20), dark, [x, -0.58, 0.3], 1, [0, Math.PI / 2, 0]);
  // The pilot is a bear
  const fur = soft("#c98a54");
  put(toy, round, fur, [0, 0.46, -0.12], 0.25); for (const x of [-0.18, 0.18]) put(toy, round, fur, [x, 0.65, -0.12], 0.09);
  const prop = group(toy); prop.position.z = 1.14;
  put(prop, round, white, [0, 0, 0], [0.1, 0.1, 0.12]); for (const a of [0, Math.PI / 2]) put(prop, round, dark, [0, 0, 0], [0.07, 0.52, 0.03], [0, 0, a]);

  // The banner follows the way the plane came
  const SEG = 34, long = max(title.length, 4), ribbon = new THREE.PlaneGeometry(1, 1, SEG, 1);
  const cloth = (mirrored: boolean) => {
    const map = drawn(1024, 192, (c) => {
      c.fillStyle = "#fffdf6"; c.fillRect(0, 0, 1024, 192);
      c.fillStyle = "#ff8f6b"; c.fillRect(0, 0, 1024, 14); c.fillRect(0, 178, 1024, 14);
      if (mirrored) { c.translate(1024, 0); c.scale(-1, 1); }
      c.fillStyle = "#1d3a5c"; c.textAlign = "center"; c.textBaseline = "middle";
      let size = 128; do { c.font = `700 ${size}px Fredoka, Quicksand, sans-serif`; size -= 6; } while (c.measureText(title).width > 940 && size > 30);
      c.fillText(title, 512, 102);
    });
    return new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: mirrored ? THREE.BackSide : THREE.FrontSide });
  };
  const banner = [false, true].map((m) => { const mesh = new THREE.Mesh(ribbon, cloth(m)); mesh.frustumCulled = false; root.add(mesh); return mesh; });
  const size = phone ? 0.42 : 0.62, length = min(phone ? 2.6 : 4.6, 1.5 + long * 0.3) * (phone ? 0.8 : 1), tall = phone ? 0.42 : 0.66;
  const path = (a: number, w: number, hh: number, out: THREE.Vector3) => out.set(sin(a) * w * wide, hh * (phone ? -0.32 : 0.44) + sin(a * 2 + 0.6) * hh * (phone ? 0.1 : 0.2), cos(a) * 3.4 - 2.6);
  const here = new THREE.Vector3(), ahead = new THREE.Vector3(), spot = new THREE.Vector3(), wide = phone ? 1.4 : 1.15;

  const shape = balloonShape(), knot = new THREE.ConeGeometry(0.1, 0.14, 12), string = new THREE.CylinderGeometry(0.008, 0.008, 1.7), thread = soft("#8aa0b8");
  const balloons = Array.from({ length: phone ? 6 : 12 }, (_, i) => {
    const g = group(root), skin = shiny(["#ff7b7b", "#ffc93c", "#5fb4f5", "#6fce7f", "#b79bf5", "#ff9f5a"][i % 6]);
    put(g, shape, skin); put(g, knot, skin, [0, -1.17, 0]); put(g, string, thread, [0, -2.05, 0]);
    const side = i % 2 ? 1 : -1;
    return { g, x: side * (0.62 + rnd(i) * 0.42), start: i / (phone ? 6 : 12), z: -0.5 - rnd(i, 1) * 3.5, s: 0.3 + rnd(i, 2) * 0.26 };
  });
  return ({ t, p, w, hh }) => {
    const a = t * 0.34 + p * 7 - 1.98, per = length / (w * wide);
    path(a, w, hh, here); path(a + 0.03, w, hh, ahead);
    toy.position.copy(here); toy.lookAt(ahead); toy.rotateZ(sin(a) * 0.4 + sin(t * 1.6) * 0.06); toy.scale.setScalar(size);
    prop.rotation.z = t * 24;
    const at = ribbon.attributes.position;
    for (let i = 0; i <= SEG; i++) {
      // u runs from the tail end of the banner to the plane, so the name reads left to right as it flies to the right
      const back = 1 - i / SEG; path(a - (size * 1.5) / (w * wide) - back * per * 1.15, w, hh, spot);
      const wave = sin(t * 5 - back * 9) * 0.07 * (0.3 + back);
      at.setXYZ(i, spot.x, spot.y + tall / 2 + wave, spot.z + wave); at.setXYZ(i + SEG + 1, spot.x, spot.y - tall / 2 + wave, spot.z - wave);
    }
    at.needsUpdate = true; ribbon.computeVertexNormals();
    balloons.forEach((b, i) => {
      const span = hh * 3.6; b.g.scale.setScalar(b.s * (phone ? 0.72 : 1));
      b.g.position.set(b.x * w + sin(t * 0.6 + i) * 0.14, wrap(b.start * span + t * 0.26 + p * 9, span) - span / 2, b.z); b.g.rotation.set(0, i, sin(t * 0.9 + i * 1.7) * 0.1);
    });
  };
};

/* ---------- Christening: white doves in the light ---------- */
const doves: Build = ({ root, theme, phone }) => {
  const white = new THREE.MeshStandardMaterial({ color: "#c6d4ee", roughness: 0.85, envMapIntensity: 0.3, side: THREE.DoubleSide }), beak = soft("#e9a15f"), eye = soft("#26313d", 0.3), ball = new THREE.SphereGeometry(1, 22, 16);
  /** One half of a wing: a blade whose back edge is cut into feathers. */
  const blade = (span: number, root0: number, tip: number, feathers: number) => {
    const s = new THREE.Shape(); s.moveTo(0, root0 * 0.4); s.quadraticCurveTo(span * 0.5, root0 * 0.62, span, tip * 0.35);
    for (let i = 0; i < feathers; i++) {
      const x = span * (1 - i / feathers), nx = span * (1 - (i + 1) / feathers), deep = -(tip + (root0 - tip) * ((i + 0.5) / feathers)) * 0.75;
      s.quadraticCurveTo(x - (x - nx) * 0.1, deep * 1.25, nx, deep * 0.82);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 6 }).rotateX(Math.PI / 2);
  };
  const inner = blade(0.8, 0.72, 0.62, 4), outer = blade(1.05, 0.62, 0.2, 6);
  const tail = new THREE.Shape(); tail.moveTo(-0.08, 0); for (let i = 0; i <= 5; i++) { const a = (i / 5 - 0.5) * 0.95; tail.quadraticCurveTo(sin(a - 0.09) * 0.94, -cos(a - 0.09) * 0.94, sin(a) * 0.82, -cos(a) * 0.82); } tail.lineTo(0.08, 0);
  const fan = new THREE.ExtrudeGeometry(tail, { depth: 0.02, bevelEnabled: false }).rotateX(Math.PI / 2);
  const make = () => {
    const g = group(root);
    put(g, ball, white, [0, 0, 0], [0.27, 0.26, 0.62]); put(g, ball, white, [0, 0.09, 0.38], [0.2, 0.21, 0.34], [-0.4, 0, 0]);
    put(g, ball, white, [0, 0.24, 0.66], 0.165); put(g, new THREE.ConeGeometry(0.045, 0.17, 10), beak, [0, 0.22, 0.86], 1, [Math.PI / 2, 0, 0]);
    for (const x of [-0.12, 0.12]) put(g, ball, eye, [x, 0.28, 0.75], 0.024);
    put(g, fan, white, [0, 0.03, -0.46], 1, [0.06, 0, 0]);
    const wings = [1, -1].map((side) => {
      const w1 = group(g); w1.position.set(side * 0.16, 0.12, 0.08); w1.scale.x = side;
      put(w1, inner, white); const w2 = group(w1); w2.position.set(0.78, 0, 0); put(w2, outer, white);
      return [w1, w2] as const;
    });
    return { g, wings };
  };
  const flock = Array.from({ length: phone ? 4 : 7 }, (_, i) => ({ ...make(), i, size: (phone ? [0.62, 0.42, 0.36, 0.3] : [1.05, 0.72, 0.6, 0.52, 0.45, 0.4, 0.36])[i], turn: i / (phone ? 4 : 7) * TAU + rnd(i) * 0.6, high: [0.5, 0.1, 0.72, -0.35, 0.3, -0.6, 0.85][i], pace: 0.2 + rnd(i, 1) * 0.07 }));
  const air = dust(root, phone ? 30 : 70, theme.accent, false);
  const here = new THREE.Vector3(), ahead = new THREE.Vector3();
  return (f) => {
    const { t, p, w, hh } = f;
    air(f);
    const path = (d: (typeof flock)[number], a: number, out: THREE.Vector3) => out.set(sin(a) * w * 1.2, d.high * hh + sin(a * 1.7 + d.i) * hh * 0.22, cos(a) * 3 - 2.4);
    flock.forEach((d) => {
      const a = d.turn + t * d.pace + p * 6;
      path(d, a, here); path(d, a + 0.04, ahead);
      d.g.position.copy(here); d.g.lookAt(ahead); d.g.rotateZ(-0.35); d.g.scale.setScalar(d.size);
      // A few strokes, then a glide
      const beat = t * 7 + d.i * 2 + p * 60, strong = 0.35 + 0.65 * max(0, min(1, sin(t * 0.55 + d.i * 1.9) * 2 + 0.9));
      const lift = sin(beat) * 0.72 * strong + 0.22, bend = sin(beat - 1.1) * 0.6 * strong - 0.12;
      d.wings.forEach(([w1, w2], k) => { w1.rotation.z = lift * (k ? -1 : 1); w2.rotation.z = bend; });
    });
  };
};

/* ---------- Anniversary: two linked rings ---------- */
const rings: Build = ({ root, theme, phone }) => {
  const pair = group(root), turn = group(pair), gold = metal(theme.accent, 0.14), pale = metal("#f4e6cf", 0.12);
  const band = new THREE.LatheGeometry(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * TAU; return new THREE.Vector2(1 + cos(a) * 0.085 + (cos(a) > 0 ? 0.02 : 0), sin(a) * 0.17); }), 96);
  const first = group(turn), second = group(turn);
  first.position.x = -0.52; second.position.x = 0.52;
  first.rotation.set(Math.PI / 2, 0, 0); second.rotation.set(0.35, 0, 0.12);
  put(first, band, gold); put(second, band, pale);
  // The stone and its claws, on the outside of the second ring
  const seat = group(second); seat.position.set(1.14, 0, 0); seat.rotation.z = -Math.PI / 2;
  const stone = new THREE.MeshPhysicalMaterial({ color: "#f6fbff", roughness: 0, metalness: 0.15, envMapIntensity: 3.2, flatShading: true, clearcoat: 1, transparent: true, opacity: 0.93 });
  put(seat, new THREE.CylinderGeometry(0.15, 0.27, 0.11, 8), stone, [0, 0.3, 0]); put(seat, new THREE.ConeGeometry(0.27, 0.26, 8), stone, [0, 0.115, 0], 1, [Math.PI, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; put(seat, new THREE.CylinderGeometry(0.018, 0.022, 0.36, 8), pale, [cos(a) * 0.21, 0.12, sin(a) * 0.21], 1, [sin(a) * 0.36, 0, -cos(a) * 0.36]); }
  const flash = new THREE.Sprite(light(glow(), "#ffffff", 0.9)); flash.position.set(0, 0.4, 0); seat.add(flash);
  const shape = heart(), hearts = Array.from({ length: phone ? 4 : 9 }, (_, i) => ({ m: put(root, shape, i % 3 ? gold : metal("#c9786a", 0.25)), i }));
  const air = dust(root, phone ? 45 : 110, theme.accentLight, true);
  return (f) => {
    const { t, p, w, hh } = f;
    air(f);
    pair.scale.setScalar(phone ? 0.36 : min(1.05, w / 5.4));
    pair.position.set(w * (phone ? 0.5 : 0.74), hh * (phone ? -0.8 : 0.12) + sin(t * 0.6) * 0.1, 0);
    turn.rotation.set(0.32 + sin(t * 0.4) * 0.14, t * 0.38 + p * 8, 0.18);
    flash.scale.setScalar(0.12 + max(0, sin(t * 1.7)) ** 12 * 1.3);
    hearts.forEach(({ m, i }) => {
      const side = i % 2 ? 1 : -1, span = hh * 2.8;
      m.scale.setScalar((0.1 + rnd(i) * 0.11) * (phone ? 0.75 : 1)); m.position.set(side * w * (0.6 + rnd(i, 1) * 0.36), wrap(rnd(i, 2) * span + t * 0.13 + p * 5, span) - span / 2, -1); m.rotation.set(0, t * 0.7 + i, sin(t * 0.5 + i) * 0.25);
    });
  };
};

/* ---------- Graduation: caps and diplomas thrown in the air ---------- */
const caps: Build = ({ root, theme, phone }) => {
  const cloth = new THREE.MeshStandardMaterial({ color: "#2c4796", roughness: 0.62 }), under = soft("#182a63"), gold = metal(theme.accent, 0.3), silk = soft(theme.accent, 0.5), paper = soft("#fbf3df"), red = shiny("#b7323f");
  const board = new THREE.BoxGeometry(1.7, 0.055, 1.7), trim = new THREE.BoxGeometry(1.74, 0.022, 1.74), crown = new THREE.CylinderGeometry(0.55, 0.62, 0.42, 28, 1), rope = new THREE.CylinderGeometry(0.02, 0.02, 1, 8), tuft = new THREE.CylinderGeometry(0.035, 0.09, 0.34, 12), knob = new THREE.SphereGeometry(0.065, 12, 10);
  const cap = () => {
    const g = group(root);
    put(g, board, cloth); put(g, trim, gold, [0, -0.034, 0]); put(g, crown, under, [0, -0.26, 0]); put(g, knob, gold, [0, 0.05, 0]);
    put(g, rope, silk, [0.42, 0.045, 0.16], [1, 0.9, 1], [0, -0.36, Math.PI / 2]);
    const tassel = group(g); tassel.position.set(0.85, 0.03, 0.32);
    put(tassel, rope, silk, [0, -0.17, 0], [1, 0.34, 1]); put(tassel, knob, gold, [0, -0.36, 0]); put(tassel, tuft, silk, [0, -0.54, 0]);
    return { g, tassel };
  };
  const roll = new THREE.CylinderGeometry(0.15, 0.15, 1.3, 24), swirl = new THREE.TorusGeometry(0.09, 0.022, 6, 20), bow = new THREE.TorusGeometry(0.11, 0.035, 8, 18);
  const diploma = () => {
    const g = group(root);
    put(g, roll, paper); for (const y of [-0.655, 0.655]) put(g, swirl, soft("#d9c79f"), [0, y, 0], 1, [Math.PI / 2, 0, 0]);
    put(g, new THREE.CylinderGeometry(0.158, 0.158, 0.13, 24), red); for (const x of [-0.1, 0.1]) put(g, bow, red, [x, 0, 0.18], [1.1, 0.75, 1], [0, 0, x * 4]);
    return { g, tassel: null };
  };
  const n = phone ? 6 : 12;
  const thrown = Array.from({ length: n }, (_, i) => ({ ...(i % 4 === 3 ? diploma() : cap()), i, x: ((i * 0.618 + 0.12) % 1) * 2 - 1, late: rnd(i, 1), take: 6 + rnd(i, 2) * 3, s: (phone ? 0.22 : 0.46) + rnd(i, 3) * (phone ? 0.1 : 0.2), z: -rnd(i, 4) * 3.2 }));
  const air = dust(root, phone ? 30 : 70, theme.accentLight, true);
  return (f) => {
    const { t, p, w, hh } = f;
    air(f);
    thrown.forEach((c) => {
      // Up, a moment at the top, and down again
      const u = wrap(t / c.take + c.late + p * 3, 1), top = 1.5 + rnd(c.i, 5) * 0.55, spin = c.i % 2 ? 1 : -1;
      const x = Math.sign(c.x || 1) * ((phone ? 0.84 : 0.58) + Math.abs(c.x) * (phone ? 0.14 : 0.36)) * w;
      c.g.scale.setScalar(c.s);
      c.g.position.set(x * (0.96 + u * 0.1), hh * (-1.45 + top * 1.6 * 4 * u * (1 - u) * 0.75), c.z);
      c.g.rotation.set(u * TAU * spin + c.i, t * 0.5 + c.i * 2, sin(u * TAU + c.i) * 0.7);
      if (c.tassel) c.tassel.rotation.set(sin(t * 3 + c.i) * 0.5, 0, 0.35 + cos(t * 2.4 + c.i) * 0.5);
    });
  };
};

/* ---------- Baby shower: a teddy bear carried by two heart balloons ---------- */
const teddy: Build = ({ root, phone }) => {
  const fur = soft("#d8a878", 0.95), pale = soft("#f7e3cb", 0.95), dark = soft("#4a3428", 0.35), ball = new THREE.SphereGeometry(1, 32, 24);
  const ride = group(root), bear = group(ride);
  put(bear, ball, fur, [0, -0.62, 0], [0.6, 0.66, 0.54]); put(bear, ball, pale, [0, -0.62, 0.22], [0.42, 0.48, 0.38]);
  const head = group(bear); head.position.set(0, 0.26, 0.04);
  put(head, ball, fur, [0, 0, 0], [0.56, 0.5, 0.5]); put(head, ball, pale, [0, -0.13, 0.36], [0.25, 0.19, 0.2]);
  put(head, ball, dark, [0, -0.05, 0.55], [0.085, 0.06, 0.05]); for (const x of [-0.2, 0.2]) { put(head, ball, dark, [x, 0.06, 0.45], 0.05); put(head, ball, new THREE.MeshBasicMaterial({ color: "#fff" }), [x + 0.015, 0.08, 0.495], 0.015); put(head, ball, soft("#f2a9a0"), [x * 1.75, -0.1, 0.36], [0.08, 0.05, 0.05]); }
  put(head, new THREE.TorusGeometry(0.06, 0.012, 8, 16, Math.PI), dark, [0, -0.16, 0.555], 1, [0, 0, Math.PI]);
  for (const x of [-0.4, 0.4]) { put(head, ball, fur, [x, 0.4, 0], [0.2, 0.2, 0.13]); put(head, ball, pale, [x, 0.4, 0.07], [0.12, 0.12, 0.08]); }
  const legs = [-0.34, 0.34].map((x) => { const l = group(bear); l.position.set(x, -1.05, 0.15); put(l, ball, fur, [0, -0.12, 0.16], [0.22, 0.24, 0.33]); put(l, ball, pale, [0, -0.12, 0.43], [0.14, 0.16, 0.09]); return l; });
  put(bear, ball, fur, [-0.58, -0.5, 0.12], [0.17, 0.36, 0.18], [0.3, 0, -0.7]); put(bear, ball, fur, [0.5, -0.06, 0.1], [0.16, 0.4, 0.17], [0, 0, -0.62]);
  const tie = shiny("#8fc4f2"); for (const x of [-0.15, 0.15]) put(bear, ball, tie, [x, -0.19, 0.47], [0.15, 0.1, 0.06], [0, 0, x * 2.5]); put(bear, ball, tie, [0, -0.19, 0.5], 0.06);
  const shape = heart(), thread = soft("#a99bb8");
  const up = [["#f58fb1", 0.36, 2.35, 0.62], ["#7fbdf0", 1.35, 1.95, 0.52]].map(([color, x, y, s], i) => {
    const b = put(ride, shape, shiny(color as string), [x as number, y as number, i * -0.3], s as number);
    // A string from the raised paw to the balloon
    const from = new THREE.Vector3(0.72, 0.24, 0.15), to = new THREE.Vector3(x as number, (y as number) - 0.62, i * -0.3);
    const line = put(ride, new THREE.CylinderGeometry(0.01, 0.01, from.distanceTo(to), 6), thread); line.position.copy(from).add(to).multiplyScalar(0.5); line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    return b;
  });
  const moon = new THREE.Shape(); moon.absarc(0, 0, 1, 0.55, TAU - 0.55, false); moon.absarc(0.62, 0, 0.6, TAU - 1.05, 1.05, true);
  const clay = [star(), shape, new THREE.ExtrudeGeometry(moon, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.12, bevelSegments: 4, curveSegments: 20 }).center()];
  const colors = ["#fbd97a", "#f7a8c4", "#a9cff2", "#bfe3c8", "#d3c3f3"].map((c) => shiny(c));
  const toys = Array.from({ length: phone ? 7 : 16 }, (_, i) => ({ m: put(root, clay[i % 3], colors[i % 5]), i }));
  return ({ t, p, w, hh }) => {
    ride.scale.setScalar(phone ? 0.4 : min(1.05, w / 5.2));
    ride.position.set(w * (phone ? 0.68 : 0.72), hh * (phone ? -0.76 : -0.08) + sin(t * 0.7) * 0.16 + sin(p * 8) * 0.3, 0);
    ride.rotation.set(0, -0.35 + sin(t * 0.35) * 0.3 + sin(p * 9) * 0.5, sin(t * 0.8) * 0.06);
    head.rotation.set(sin(t * 0.9) * 0.06, sin(t * 0.5) * 0.22, sin(t * 0.8) * 0.1); legs.forEach((l, i) => { l.rotation.x = sin(t * 1.7 + i * Math.PI) * 0.24; });
    up.forEach((b, i) => { b.rotation.y = sin(t * 0.8 + i) * 0.35; });
    toys.forEach(({ m, i }) => {
      const side = i % 2 ? 1 : -1, span = hh * 3;
      m.scale.setScalar((0.13 + rnd(i) * 0.14) * (phone ? 0.8 : 1)); m.position.set(side * w * (0.55 + rnd(i, 1) * 0.42), wrap(rnd(i, 2) * span + t * 0.1 + p * 4, span) - span / 2, -1.5 - rnd(i, 3) * 2); m.rotation.set(sin(t * 0.4 + i) * 0.35, sin(t * 0.5 + i * 2) * 0.7, sin(t * 0.3 + i) * 0.4);
    });
  };
};

/* ---------- Reunions and other events: sky lanterns, a star lantern (parol) and fireworks ---------- */
const lanterns: Build = ({ root, theme, phone }) => {
  const map = glow(), warm = light(map, "#ff9a3d", 0.55);
  const paper = new THREE.LatheGeometry([[0.3, -0.62], [0.36, -0.4], [0.47, 0.1], [0.5, 0.4], [0.42, 0.6], [0.2, 0.7], [0, 0.72]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const y = paper.attributes.position, shade = new Float32Array(y.count * 3), low = new THREE.Color("#fff0b8"), mid = new THREE.Color("#ff9d3a"), high = new THREE.Color("#b93f1c"), c = new THREE.Color();
  for (let i = 0; i < y.count; i++) { const u = (y.getY(i) + 0.62) / 1.34; (u < 0.45 ? c.copy(low).lerp(mid, u / 0.45) : c.copy(mid).lerp(high, (u - 0.45) / 0.55)).toArray(shade, i * 3); }
  paper.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }), hoop = new THREE.TorusGeometry(0.3, 0.014, 6, 24), wire = soft("#4a2412");
  const sky = Array.from({ length: phone ? 9 : 20 }, (_, i) => {
    const g = group(root); put(g, paper, lit); put(g, hoop, wire, [0, -0.62, 0], 1, [Math.PI / 2, 0, 0]);
    const s = new THREE.Sprite(warm); s.scale.setScalar(2.3); s.position.y = -0.1; g.add(s);
    return { g, i, x: (rnd(i) * 2 - 1) * 1.15, z: -1 - rnd(i, 1) * 7, s: 0.42 + rnd(i, 2) * 0.3 };
  });
  // The star: ten facets a side, each its own color, like colored paper with a bulb behind it
  const parol = group(root), face: number[] = [], paint: number[] = [], hues = ["#ff5d5d", "#ffc545", "#39c0ae", "#ff8ec2", "#6b95ff"].map((h) => new THREE.Color(h));
  for (const z of [0.34, -0.34]) for (let i = 0; i < 10; i++) {
    const at = (k: number) => { const a = (k / 10) * TAU + Math.PI / 2, r = k % 2 ? 0.46 : 1.1; return [cos(a) * r, sin(a) * r, 0]; };
    face.push(0, 0, z, ...at(i), ...at(i + 1));
    const hue = hues[(i >> 1) % 5], dim = i % 2 ? 0.62 : 1;
    paint.push(1, 0.96, 0.8); for (let k = 0; k < 2; k++) paint.push(hue.r * dim, hue.g * dim, hue.b * dim);
  }
  const starShape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(face, 3)).setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
  put(parol, starShape, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  put(parol, new THREE.TorusGeometry(1.24, 0.035, 8, 64), metal(theme.accentLight, 0.3));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial(), 20);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cos(a) * 1.24, sin(a) * 1.24, 0.03)); bulbs.setColorAt(i, hues[i % 5]); }
  parol.add(bulbs);
  const halo = new THREE.Sprite(light(map, "#ffb36b", 0.5)); halo.scale.setScalar(4.6); halo.position.z = -0.5; parol.add(halo);
  const strip = new THREE.PlaneGeometry(0.075, 0.85).translate(0, -0.42, 0);
  const tails = [-0.68, 0.68].map((x, k) => { const g = group(parol); g.position.set(x, -0.98, 0); for (let i = 0; i < 6; i++) put(g, strip, new THREE.MeshBasicMaterial({ color: hues[(i + k) % 5], side: THREE.DoubleSide }), [0, 0, 0], 1, [0, 0, (i - 2.5) * 0.09]); return g; });
  // Fireworks
  const SPARKS = phone ? 60 : 110;
  const bursts = Array.from({ length: phone ? 2 : 4 }, (_, b) => {
    const at = new Float32Array(SPARKS * 3), points = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3)),
      new THREE.PointsMaterial({ map, size: 0.17, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.frustumCulled = false; root.add(points);
    const aim = Array.from({ length: SPARKS }, (_, i) => { const u = rnd(i, b) * 2 - 1, a = rnd(i, b + 9) * TAU, r = Math.sqrt(1 - u * u), v = 0.75 + rnd(i, b + 5) * 0.35; return [r * cos(a) * v, r * sin(a) * v, u * v]; });
    return { at, points, aim, b };
  });
  const color = new THREE.Color();
  return ({ t, p, w, hh }) => {
    sky.forEach((l) => {
      const span = hh * 4.4; l.g.scale.setScalar(l.s * (phone ? 0.8 : 1));
      l.g.position.set(l.x * w * (1 - l.z * 0.08) + sin(t * 0.3 + l.i) * 0.3, wrap(rnd(l.i, 3) * span + t * 0.24 + p * 8, span) - span / 2, l.z); l.g.rotation.set(sin(t * 0.5 + l.i) * 0.08, t * 0.2 + l.i, sin(t * 0.6 + l.i * 2) * 0.1);
    });
    parol.scale.setScalar(phone ? 0.32 : min(0.58, w / 9));
    parol.position.set(w * (phone ? 0.7 : 0.78), hh * (phone ? -0.82 : -0.66), 0);
    parol.rotation.set(0, sin(t * 0.5) * 0.7 + p * 6, sin(t * 0.8) * 0.05); tails.forEach((g, i) => { g.rotation.z = sin(t * 1.3 + i) * 0.16; });
    const step = Math.floor(t * 2.5);
    for (let i = 0; i < 20; i++) bulbs.setColorAt(i, color.copy(hues[(i + step) % 5]).multiplyScalar((i + step) % 2 ? 1 : 0.4));
    bulbs.instanceColor!.needsUpdate = true;
    bursts.forEach(({ at, points, aim, b }) => {
      const clock = (t + p * 14) / 3.6 + b * 0.37, round0 = Math.floor(clock), u = (clock - round0) * 1.35, grow = 1 - Math.exp(-4.5 * u), size = (phone ? 0.95 : 1.7) * (0.8 + rnd(round0, b) * 0.4);
      const x = (rnd(round0, b + 1) * 2 - 1) * w * 0.95, top = hh * (0.35 + rnd(round0, b + 2) * 0.6);
      aim.forEach(([ax, ay, az], i) => at.set([x + ax * size * grow, top + ay * size * grow - u * u * 0.75, -3 + az * size * grow], i * 3));
      points.geometry.attributes.position.needsUpdate = true;
      const m = points.material; m.color.copy(hues[(round0 + b) % 5]).lerp(low, 0.35); m.opacity = max(0, min(1, (1 - u) * 1.6)); m.size = 0.2 * (1 - u * 0.4);
    });
  };
};

export const SHOWS: Record<string, Build> = { chandelier, disco, plane, doves, rings, caps, teddy, lanterns };
