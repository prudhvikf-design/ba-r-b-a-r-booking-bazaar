import type { BookingStatus } from "@/lib/types";

export interface CustomerBooking {
  customer_id?: string | null;
  start_at: string;
  status: BookingStatus;
  service_name: string;
  price_paise: number;
  notes: string | null;
  profiles?: { full_name: string; phone: string | null } | null;
}

export interface SalonCustomer {
  id: string;
  name: string;
  phone: string | null;
  visits: number;
  upcoming: number;
  noShows: number;
  spentPaise: number;
  /** Services this customer has booked, most requested first. */
  services: { name: string; count: number }[];
  /** Services in their pending or confirmed upcoming bookings. */
  wants: string[];
  nextVisit: string | null;
  lastVisit: string | null;
  lastNote: string | null;
}

/** Groups a salon's bookings into one row per customer for the owner's Customers tab. */
export function salonCustomers(
  rows: readonly CustomerBooking[],
  now: number = Date.now(),
): SalonCustomer[] {
  const map = new Map<string, SalonCustomer & { svc: Map<string, number>; noteAt: string }>();
  for (const b of rows) {
    if (!b.customer_id) continue;
    let c = map.get(b.customer_id);
    if (!c) {
      c = {
        id: b.customer_id,
        name: b.profiles?.full_name || "Customer",
        phone: b.profiles?.phone ?? null,
        visits: 0,
        upcoming: 0,
        noShows: 0,
        spentPaise: 0,
        services: [],
        wants: [],
        nextVisit: null,
        lastVisit: null,
        lastNote: null,
        svc: new Map(),
        noteAt: "",
      };
      map.set(b.customer_id, c);
    }
    if (b.status !== "cancelled") c.svc.set(b.service_name, (c.svc.get(b.service_name) ?? 0) + 1);
    if (b.notes && b.start_at > c.noteAt) {
      c.lastNote = b.notes;
      c.noteAt = b.start_at;
    }
    const future = new Date(b.start_at).getTime() > now;
    if ((b.status === "pending" || b.status === "confirmed") && future) {
      c.upcoming++;
      if (!c.wants.includes(b.service_name)) c.wants.push(b.service_name);
      if (!c.nextVisit || b.start_at < c.nextVisit) c.nextVisit = b.start_at;
    }
    if (b.status === "completed") {
      c.visits++;
      c.spentPaise += b.price_paise;
      if (!c.lastVisit || b.start_at > c.lastVisit) c.lastVisit = b.start_at;
    }
    if (b.status === "no_show") c.noShows++;
  }
  return [...map.values()]
    .map(({ svc, noteAt: _n, ...c }) => ({
      ...c,
      services: [...svc]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => {
      // Customers with upcoming visits first (soonest first), then most recent visitors.
      if (a.nextVisit && b.nextVisit) return a.nextVisit.localeCompare(b.nextVisit);
      if (a.nextVisit) return -1;
      if (b.nextVisit) return 1;
      return (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "");
    });
}
