import { useEffect, useState, type FC } from "react";

/**
 * A scene is the world an invitation scrolls through (`style.scene`). "cinema", the wedding's moving photos, lives in Home.tsx;
 * every other scene is one file in this folder with its own drawing, story, program and facts. Each loads only when used.
 */
export type SceneKit = {
  World: FC;                          // fixed drawing behind the whole page
  Hero: FC<{ emblem: string | null }>; // first screen
  Story: FC<{ emblem: string | null }>; // the chapters, told while the screen stays put
  Program: FC;
  Facts: FC;
  Finale?: FC;                        // extra drawing behind the last screen
};

const LOADERS: Record<string, () => Promise<{ default: SceneKit }>> = {
  ballroom: () => import("./ballroom"), record: () => import("./record"), sky: () => import("./sky"), window: () => import("./window"),
  album: () => import("./album"), campus: () => import("./campus"), nursery: () => import("./nursery"), fiesta: () => import("./fiesta"),
};

/** null while loading; undefined for the cinematic scene, or when a scene can't be downloaded. */
export function useSceneKit(scene: string): SceneKit | null | undefined {
  const [loaded, setLoaded] = useState<{ scene: string; kit?: SceneKit } | null>(null);
  useEffect(() => {
    let on = true;
    LOADERS[scene]?.().then((m) => on && setLoaded({ scene, kit: m.default }), () => on && setLoaded({ scene }));
    return () => { on = false; };
  }, [scene]);
  if (!LOADERS[scene]) return undefined;
  return loaded?.scene === scene ? loaded.kit : null;
}
