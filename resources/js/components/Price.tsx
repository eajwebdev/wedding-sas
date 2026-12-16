import { peso, type Offer } from "@/lib/trial";

/** Today's price, with the usual price struck through while a sale runs. */
export default function Price({ offer }: { offer: Offer }) {
  if (!offer.sale) return <>{peso(offer.price)}</>;
  return (
    <span className="price-tag">
      <s aria-label={`was ${peso(offer.regular)}`}>{peso(offer.regular)}</s> <b>{peso(offer.price)}</b>
    </span>
  );
}
