/** An unpaid invitation: when it will be deleted (null: not while online payment is off), and the one-time price in pesos. */
export type Trial = { endsAt: string | null; price: number };

export const peso = (amount: number) => `₱${amount.toLocaleString("en-PH")}`;

export function timeLeft(endsAt: string) {
  const ms = Date.parse(endsAt) - Date.now();
  if (ms <= 0) return "Trial ended";
  const hours = Math.ceil(ms / 3600000);
  if (hours <= 1) return "Less than 1 hour left";
  return hours < 48 ? `${hours} hours left` : `${Math.ceil(hours / 24)} days left`;
}

export const deleteDate = (endsAt: string) => new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(endsAt));
