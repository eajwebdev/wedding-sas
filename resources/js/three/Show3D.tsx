import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { SceneState } from "@/components/CinematicCanvas";
import type { Theme } from "@/lib/content";
import { SHOWS } from "./shows";

/**
 * Draws one of the 3D shows between the scene's background and the words. It follows the scroll and the mouse or phone tilt, stops
 * while it can't be seen, and draws fewer pixels, then only while scrolling, on a phone that can't keep up.
 */
export default function Show3D({ kind, theme, title, state }: { kind: string; theme: Theme; title: string; state: RefObject<SceneState> }) {
  const mount = useRef<HTMLDivElement>(null);
  const colors = JSON.stringify(theme);
  useEffect(() => {
    const host = mount.current!, build = SHOWS[kind];
    if (!build) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; } // no 3D here: the drawn scene is enough
    const phone = window.innerWidth < 760;
    let sharp = Math.min(window.devicePixelRatio || 1, phone ? 1.6 : 1.5);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60), root = new THREE.Group();
    camera.position.z = 12;
    scene.add(root);
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), env = pmrem.fromScene(room, 0.03);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.75;
    const key = new THREE.DirectionalLight("#fff6e8", 2.2), sky = new THREE.HemisphereLight("#ffffff", "#7f8fb5", 0.9);
    key.position.set(4, 7, 8);
    scene.add(key, sky);
    const move = build({ root, theme, phone, title });

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, clock = 0, p = -1, slow = 0, timed = 0, onlyScroll = calm, w = 1;
    const hh = Math.tan((35 / 2) * (Math.PI / 180)) * 12;
    const size = () => {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      w = hh * camera.aspect;
      renderer.setPixelRatio(sharp);
      renderer.setSize(width, height, false);
      wake();
    };
    const frame = (now: number) => {
      raf = 0;
      const s = state.current;
      if (document.hidden) return; // visibilitychange starts it again
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
      last = now;
      const target = s?.progress ?? 0, before = p;
      p = p < 0 ? target : p + (target - p) * Math.min(1, dt * 7);
      if (Math.abs(target - p) < 0.0002) p = target;
      if (!onlyScroll) clock += dt;
      if (!s?.covered) {
        move({ t: calm ? 4 + p * 26 : clock + 4, p, w, hh });
        root.rotation.y += ((s?.pointer.x ?? 0) * 0.07 - root.rotation.y) * 0.06;
        root.rotation.x += ((s?.pointer.y ?? 0) * -0.05 - root.rotation.x) * 0.06;
        // Phones have no empty sides, so the show steps back once there is text to read
        host.style.opacity = phone ? String(1 - (s?.heroFade ?? 0) * 0.45) : "1";
        renderer.render(scene, camera);
        if (!onlyScroll && ++timed > 20) { slow += dt; if (timed === 80) { if (slow / 60 > 0.045) { if (sharp > 0.8) { sharp = 0.75; size(); } else onlyScroll = true; } timed = slow = 0; } }
      }
      if (!onlyScroll || p !== target || before !== p) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const shown = () => { last = 0; timed = slow = 0; wake(); };
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); raf = -1; };
    const back = () => { raf = 0; shown(); };
    const resized = new ResizeObserver(size);
    resized.observe(host);
    window.addEventListener("scroll", wake, { passive: true });
    document.addEventListener("visibilitychange", shown);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    renderer.domElement.addEventListener("webglcontextrestored", back);
    size();
    return () => {
      cancelAnimationFrame(raf);
      raf = -1;
      resized.disconnect();
      window.removeEventListener("scroll", wake);
      document.removeEventListener("visibilitychange", shown);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.domElement.removeEventListener("webglcontextrestored", back);
      const used = new Set<{ dispose: () => void }>([env, pmrem, room]);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) used.add(m.geometry);
        for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { used.add(x); const map = (x as THREE.MeshStandardMaterial).map; if (map) used.add(map); }
        if (o instanceof THREE.InstancedMesh) used.add(o);
      });
      used.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss(); // browsers allow only a few at a time, and the dashboard's preview switches often
      renderer.domElement.remove();
    };
  }, [kind, colors, title, state]);
  return <div ref={mount} className="show-3d" aria-hidden="true" />;
}
