/**
 * Until the bookings table has its own payment and instruction columns (migration 0005),
 * the customer's choices travel to the salon inside the booking note, which create_booking
 * already stores and shows to the owner.
 */
export const PAYMENT_CHOICES = [
  { value: "pay_at_salon", label: "Pay at salon" },
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
] as const;

export type PaymentChoice = (typeof PAYMENT_CHOICES)[number]["value"];

export const NOTES_MAX = 500;

export interface BookingInstructions {
  payment: PaymentChoice;
  /** "HH:MM" 24-hour, or empty. */
  finishBy: string;
  notes: string;
}

function clock(t: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h >= 12 ? "pm" : "am"}`;
}

/** The note sent with the booking, or "" when there is nothing to send. */
export function composeBookingNotes(i: BookingInstructions): string {
  const label = PAYMENT_CHOICES.find((p) => p.value === i.payment)?.label ?? "Pay at salon";
  const parts = [`Payment: ${label}`];
  const finish = clock(i.finishBy.trim());
  if (finish) parts.push(`Must finish by: ${finish}`);
  const text = i.notes.trim();
  if (text) parts.push(text);
  return parts.join("\n").slice(0, NOTES_MAX);
}

/** Characters left for the customer's own words after the structured lines. */
export function freeTextBudget(i: Omit<BookingInstructions, "notes">): number {
  return NOTES_MAX - composeBookingNotes({ ...i, notes: "" }).length - 1;
}
