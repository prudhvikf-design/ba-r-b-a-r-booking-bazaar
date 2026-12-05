import type { BookingStatus } from "@/lib/types";

export interface StatBooking {
  status: BookingStatus;
  start_at: string;
  end_at: string;
  price_paise: number;
  service_name: string;
  salons: {
    id: string;
    name: string;
    slug: string;
    area: string;
    city: string;
    is_demo: boolean;
  } | null;
}

export interface RecentSalon {
  id: string;
  name: string;
  slug: string;
  area: string;
  city: string;
  visits: number;
  lastService: string;
  lastVisit: string;
}

export interface CustomerStats {
  upcoming: number;
  completed: number;
  spentPaise: number;
  cancelled: number;
  favourite: RecentSalon | null;
  recentSalons: RecentSalon[];
}

/** Summarises a customer's bookings for their dashboard. Only completed visits count as spending. */
export function customerStats(
  bookings: readonly StatBooking[],
  now: number = Date.now(),
): CustomerStats {
  let upcoming = 0;
  let completed = 0;
  let spentPaise = 0;
  let cancelled = 0;
  const salons = new Map<string, RecentSalon>();

  for (const b of bookings) {
    if ((b.status === "pending" || b.status === "confirmed") && new Date(b.end_at).getTime() > now)
      upcoming++;
    if (b.status === "cancelled") cancelled++;
    if (b.status !== "completed") continue;
    completed++;
    spentPaise += b.price_paise;
    if (!b.salons) continue;
    const prev = salons.get(b.salons.id);
    if (!prev) {
      salons.set(b.salons.id, {
        id: b.salons.id,
        name: b.salons.name,
        slug: b.salons.slug,
        area: b.salons.area,
        city: b.salons.city,
        visits: 1,
        lastService: b.service_name,
        lastVisit: b.start_at,
      });
    } else {
      prev.visits++;
      if (b.start_at > prev.lastVisit) {
        prev.lastVisit = b.start_at;
        prev.lastService = b.service_name;
      }
    }
  }

  const recentSalons = [...salons.values()].sort((a, b) => b.lastVisit.localeCompare(a.lastVisit));
  const favourite =
    [...salons.values()].sort(
      (a, b) => b.visits - a.visits || b.lastVisit.localeCompare(a.lastVisit),
    )[0] ?? null;
  return { upcoming, completed, spentPaise, cancelled, favourite, recentSalons };
}

/** "today", "tomorrow", "in 3 days" or "in 5 hours" for the next appointment. */
export function timeUntil(iso: string, now: number = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "now";
  const hours = ms / 3_600_000;
  if (hours < 1) return `in ${Math.max(1, Math.round(ms / 60_000))} min`;
  if (hours < 24) return `in ${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return days === 1 ? "tomorrow" : `in ${days} days`;
}
