import { useState } from "react";
import { X } from "lucide-react";
import { saleEnds, type Offer } from "@/lib/trial";
import Price from "./Price";

/** The running sale, across the top of the sample, so every visitor sees it before they scroll. */
export default function OfferBar({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem("offer-bar-closed") === "1"; } catch { return false; } });
  if (!offer.sale || closed) return null;
  function close() {
    try { sessionStorage.setItem("offer-bar-closed", "1"); } catch {}
    setClosed(true);
    onClose();
  }
  return (
    <aside className="offer-bar" aria-label={offer.sale.name}>
      <p>
        <strong>{offer.sale.name}</strong>
        <span>Your own invitation for <Price offer={offer} /> · until {saleEnds(offer.sale.endsAt)} only</span>
      </p>
      <a href="/create">Create yours</a>
      <button type="button" onClick={close} aria-label="Hide the offer"><X size={16} /></button>
    </aside>
  );
}

/** Whether the bar is showing, for the elements that sit below it. */
export const offerBarShown = (offer?: Offer | null) => {
  if (!offer?.sale) return false;
  try { return sessionStorage.getItem("offer-bar-closed") !== "1"; } catch { return true; }
};
