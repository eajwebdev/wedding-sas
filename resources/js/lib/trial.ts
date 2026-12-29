/** A limited-time price, such as a December sale. `endsAt`: its last moment. */
export type Sale = { name: string; endsAt: string };
/** What an invitation costs today (`price`), its usual price, and the sale behind the difference, if any. Whole pesos. */
export type Offer = { price: number; regular: number; sale: Sale | null };
/** An unpaid invitation: when it will be deleted (null: not while online payment is off), and what paying costs. */
export type Trial = Offer & { endsAt: string | null };

export const peso = (amount: number) => `₱${amount.toLocaleString("en-PH")}`;

export function timeLeft(endsAt: string) {
  const ms = Date.parse(endsAt) - Date.now();
  if (ms <= 0) return "Trial ended";
  const hours = Math.ceil(ms / 3600000);
  if (hours <= 1) return "Less than 1 hour left";
  return hours < 48 ? `${hours} hours left` : `${Math.ceil(hours / 24)} days left`;
}

export const deleteDate = (endsAt: string) => new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(endsAt));

/** "December 31", in Philippine time, where promos end; with the year when it is not this one ("January 31, 2027"). */
export const saleEnds = (endsAt: string) => {
  const year = (d: Date) => new Intl.DateTimeFormat("en-PH", { year: "numeric", timeZone: "Asia/Manila" }).format(d);
  const last = new Date(endsAt);
  return new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", year: year(last) === year(new Date()) ? undefined : "numeric", timeZone: "Asia/Manila" }).format(last);
};

/** One sentence about the sale, or "" when there is none. */
export const saleNote = (o: Offer) => (o.sale ? `${o.sale.name}: ${peso(o.price)} instead of ${peso(o.regular)}, until ${saleEnds(o.sale.endsAt)} only.` : "");
