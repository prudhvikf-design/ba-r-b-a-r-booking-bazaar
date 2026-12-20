/**
 * Platform commission: a flat 10% of the price of every completed booking,
 * the same for every salon. Cancelled, no-show, pending and confirmed bookings
 * owe nothing. Amounts are integer paise.
 *
 * The rate is not stored per booking, so changing COMMISSION_RATE changes the
 * figures shown for past bookings too.
 */
export const COMMISSION_RATE = 0.1;

export const COMMISSION_PERCENT_LABEL = `${Math.round(COMMISSION_RATE * 100)}%`;

export function commissionPaise(pricePaise: number, rate: number = COMMISSION_RATE): number {
  return Math.round(pricePaise * rate);
}

export function percentLabel(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

export type CommissionBooking = {
  salon_id: string;
  price_paise: number;
  status: string;
  start_at: string;
};

export type CommissionTotals = {
  bookings: number;
  revenuePaise: number;
  commissionPaise: number;
};

/** "2026-12" for a timestamp, in India time. */
export function monthKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date(iso))
    .slice(0, 7);
}

/** "Dec 2026" for a month key such as "2026-12". */
export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 15)));
}

/** Totals per salon for completed bookings, optionally limited to one month. */
export function commissionBySalon(
  bookings: CommissionBooking[],
  month: string | null = null,
  rate: number = COMMISSION_RATE,
): Map<string, CommissionTotals> {
  const out = new Map<string, CommissionTotals>();
  for (const b of bookings) {
    if (b.status !== "completed") continue;
    if (month && monthKey(b.start_at) !== month) continue;
    const t = out.get(b.salon_id) ?? { bookings: 0, revenuePaise: 0, commissionPaise: 0 };
    t.bookings += 1;
    t.revenuePaise += b.price_paise;
    t.commissionPaise += commissionPaise(b.price_paise, rate);
    out.set(b.salon_id, t);
  }
  return out;
}

export function sumTotals(values: Iterable<CommissionTotals>): CommissionTotals {
  const t = { bookings: 0, revenuePaise: 0, commissionPaise: 0 };
  for (const v of values) {
    t.bookings += v.bookings;
    t.revenuePaise += v.revenuePaise;
    t.commissionPaise += v.commissionPaise;
  }
  return t;
}

/** Month keys that have at least one completed booking, newest first. */
export function completedMonths(bookings: CommissionBooking[]): string[] {
  const set = new Set<string>();
  for (const b of bookings) if (b.status === "completed") set.add(monthKey(b.start_at));
  return [...set].sort().reverse();
}
