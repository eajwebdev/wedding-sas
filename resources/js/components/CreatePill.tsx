import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type { Offer } from "@/lib/trial";
import Price from "./Price";

/**
 * "Create your own" on the sample. It slides in once the visitor has started scrolling, waits in the corner, and steps
 * aside for the 3D gallery and the RSVP form, which have buttons of their own down there.
 */
export default function CreatePill({ opened, offer }: { opened: boolean; offer?: Offer | null }) {
  const [shown, setShown] = useState(false);
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem("create-pill-closed") === "1"; } catch { return false; } });

  useEffect(() => {
    if (!opened || closed) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = window.innerHeight * 0.75;
      const busy = ["gallery", "rsvp"].some((id) => {
        const r = document.getElementById(id)?.getBoundingClientRect();
        return r !== undefined && r.top < line && r.bottom > line;
      });
      setShown(window.scrollY > window.innerHeight * 0.5 && !busy);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [opened, closed]);

  if (!opened || closed) return null;
  function close() {
    try { sessionStorage.setItem("create-pill-closed", "1"); } catch {}
    setClosed(true);
  }
  return (
    <aside className={`create-pill ${shown ? "shown" : ""}`} inert={!shown} aria-label="Create your own invitation">
      <a href="/create"><Sparkles size={16} strokeWidth={1.7} /> <span>Create your own invitation</span>{offer?.sale && <span className="pill-price"><Price offer={offer} /></span>}</a>
      <button type="button" onClick={close} aria-label="Hide this"><X size={15} /></button>
    </aside>
  );
}
