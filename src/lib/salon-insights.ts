import { addDaysToDateString, istDateString } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

export interface InsightBooking {
  start_at: string;
  status: BookingStatus;
  service_name: string;
  price_paise: number;
  staff?: { name: string } | null;
}

export interface SalonInsights {
  /** Completed revenue in the current IST calendar month. */
  monthEarningsPaise: number;
  monthCompleted: number;
  /** Share of finished appointments (completed + no-show) where the customer didn't come, 0 to 1. */
  noShowRate: number;
  cancelRate: number;
  /** One point per IST day for the last `days` days, oldest first. */
  daily: { date: string; earningsPaise: number; bookings: number }[];
  topServices: { name: string; count: number; earningsPaise: number }[];
  topStaff: { name: string; count: number }[];
  busiestWeekday: number | null;
}

/** Business numbers for the owner's Insights tab, all in IST. Only completed visits count as earnings. */
export function salonInsights(
  rows: readonly InsightBooking[],
  now: Date = new Date(),
  days = 30,
): SalonInsights {
  const today = istDateString(now);
  const month = today.slice(0, 7);
  const first = addDaysToDateString(today, -(days - 1));
  const daily = new Map<string, { date: string; earningsPaise: number; bookings: number }>();
  for (let i = 0; i < days; i++) {
    const d = addDaysToDateString(first, i);
    daily.set(d, { date: d, earningsPaise: 0, bookings: 0 });
  }
  const services = new Map<string, { name: string; count: number; earningsPaise: number }>();
  const staff = new Map<string, number>();
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  let monthEarningsPaise = 0;
  let monthCompleted = 0;
  let completed = 0;
  let noShows = 0;
  let cancelled = 0;

  for (const b of rows) {
    const day = istDateString(new Date(b.start_at));
    if (b.status === "cancelled") {
      cancelled++;
      continue;
    }
    const point = daily.get(day);
    if (point) point.bookings++;
    if (b.status === "no_show") noShows++;
    if (b.status !== "completed") continue;
    completed++;
    if (day.startsWith(month)) {
      monthEarningsPaise += b.price_paise;
      monthCompleted++;
    }
    if (point) point.earningsPaise += b.price_paise;
    const svc = services.get(b.service_name) ?? {
      name: b.service_name,
      count: 0,
      earningsPaise: 0,
    };
    svc.count++;
    svc.earningsPaise += b.price_paise;
    services.set(b.service_name, svc);
    if (b.staff?.name) staff.set(b.staff.name, (staff.get(b.staff.name) ?? 0) + 1);
    weekdays[new Date(`${day}T12:00:00Z`).getUTCDay()]!++;
  }

  const max = Math.max(...weekdays);
  return {
    monthEarningsPaise,
    monthCompleted,
    noShowRate: completed + noShows ? noShows / (completed + noShows) : 0,
    cancelRate: rows.length ? cancelled / rows.length : 0,
    daily: [...daily.values()],
    topServices: [...services.values()]
      .sort((a, b) => b.earningsPaise - a.earningsPaise)
      .slice(0, 5),
    topStaff: [...staff.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    busiestWeekday: max > 0 ? weekdays.indexOf(max) : null,
  };
}
