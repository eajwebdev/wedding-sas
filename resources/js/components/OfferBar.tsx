import { useState } from "react";
import { X } from "lucide-react";
import { saleEnds, type Offer } from "@/lib/trial";

/**
 * "Create yours" across the top of the sample, so every visitor sees it before they scroll. No price here: the price
 * is shown inside, once they have made their invitation. A running sale only says that there is one, and until when.
 */
export default function OfferBar({ offer, event, onClose }: { offer?: Offer | null; event: string; onClose: () => void }) {
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem("offer-bar-closed") === "1"; } catch { return false; } });
  if (closed) return null;
  function close() {
    try { sessionStorage.setItem("offer-bar-closed", "1"); } catch {}
    setClosed(true);
    onClose();
  }
  const sale = offer?.sale;
  return (
    <aside className="offer-bar" aria-label="Create your own invitation">
      <p>
        <strong>{sale ? sale.name : "Free to try"}</strong>
        <span>This is a sample. Make yours in 60 seconds, no card needed{sale ? `, until ${saleEnds(sale.endsAt)}` : ""}.</span>
      </p>
      <a href={`/create?event=${event}`}>Create yours free</a>
      <button type="button" onClick={close} aria-label="Hide this"><X size={16} /></button>
    </aside>
  );
}

/** Whether the bar is showing, for the elements that sit below it. */
export const offerBarShown = () => {
  try { return sessionStorage.getItem("offer-bar-closed") !== "1"; } catch { return true; }
};
