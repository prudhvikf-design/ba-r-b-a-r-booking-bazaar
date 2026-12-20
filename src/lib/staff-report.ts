import { addDaysToDateString, istDateString } from "@/lib/format";

/** A booking row as the owner reports need it. Money is integer paise. */
export interface ReportBooking {
  start_at: string;
  status: string;
  price_paise: number;
  service_name: string;
  staff_id: string;
  customer_id: string;
}

export interface ReportTip {
  staff_id: string;
  amount_paise: number;
  created_at: string;
}

export interface ReportReview {
  staff_id: string;
  rating: number;
  rating_scale: string;
  created_at: string;
}

export interface ReportStaff {
  id: string;
  name: string;
}

export type ReportPeriod = "today" | "7d" | "30d" | "90d" | "custom";

export interface DateRange {
  /** Inclusive, YYYY-MM-DD in India time. */
  from: string;
  /** Inclusive, YYYY-MM-DD in India time. */
  to: string;
}

export interface ServiceLine {
  service: string;
  count: number;
  revenuePaise: number;
}

export interface StaffLine {
  staffId: string;
  name: string;
  completed: number;
  customers: number;
  revenuePaise: number;
  cancelled: number;
  noShow: number;
  upcoming: number;
  services: ServiceLine[];
  tipsPaise: number;
  /** Average rating out of 5, or null without reviews. */
  rating: number | null;
  reviews: number;
}

export interface DayLine {
  date: string;
  completed: number;
  revenuePaise: number;
}

export interface StaffReport {
  range: DateRange;
  staff: StaffLine[];
  services: ServiceLine[];
  days: DayLine[];
  totals: {
    completed: number;
    customers: number;
    revenuePaise: number;
    cancelled: number;
    noShow: number;
    tipsPaise: number;
  };
  topByServices: StaffLine | null;
  topByRevenue: StaffLine | null;
}

/** The date range a period covers, ending today in India time. */
export function rangeForPeriod(
  period: ReportPeriod,
  custom?: DateRange,
  today: string = istDateString(),
): DateRange {
  if (period === "today") return { from: today, to: today };
  if (period === "7d") return { from: addDaysToDateString(today, -6), to: today };
  if (period === "30d") return { from: addDaysToDateString(today, -29), to: today };
  if (period === "90d") return { from: addDaysToDateString(today, -89), to: today };
  if (custom && custom.from && custom.to) {
    return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  }
  return { from: today, to: today };
}

/** UTC instants bounding an India-time date range, for the database query. */
export function rangeToUtcBounds(range: DateRange): { startIso: string; endIso: string } {
  // India is UTC+05:30 with no daylight saving.
  const start = new Date(`${range.from}T00:00:00+05:30`);
  const end = new Date(`${addDaysToDateString(range.to, 1)}T00:00:00+05:30`);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

const istDay = (iso: string) => istDateString(new Date(iso));

function serviceLines(rows: ReportBooking[]): ServiceLine[] {
  const map = new Map<string, ServiceLine>();
  for (const r of rows) {
    const line = map.get(r.service_name) ?? { service: r.service_name, count: 0, revenuePaise: 0 };
    line.count += 1;
    line.revenuePaise += r.price_paise;
    map.set(r.service_name, line);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.revenuePaise - a.revenuePaise);
}

/**
 * Build per-employee performance and revenue for a date range.
 * Revenue and services count only completed bookings.
 */
export function buildStaffReport(
  bookings: ReportBooking[],
  staff: ReportStaff[],
  range: DateRange,
  now: Date = new Date(),
  extras: { tips?: ReportTip[]; reviews?: ReportReview[] } = {},
): StaffReport {
  const inDay = (iso: string) => {
    const d = istDay(iso);
    return d >= range.from && d <= range.to;
  };
  const tips = (extras.tips ?? []).filter((t) => inDay(t.created_at));
  const reviews = (extras.reviews ?? []).filter((r) => inDay(r.created_at));
  const inRange = bookings.filter((b) => {
    const d = istDay(b.start_at);
    return d >= range.from && d <= range.to;
  });
  const completed = inRange.filter((b) => b.status === "completed");

  const names = new Map(staff.map((s) => [s.id, s.name]));
  const ids = new Set<string>(staff.map((s) => s.id));
  for (const b of inRange) ids.add(b.staff_id);
  for (const t of tips) ids.add(t.staff_id);

  const lines: StaffLine[] = [...ids].map((id) => {
    const mine = inRange.filter((b) => b.staff_id === id);
    const done = mine.filter((b) => b.status === "completed");
    return {
      staffId: id,
      name: names.get(id) ?? "Former team member",
      completed: done.length,
      customers: new Set(done.map((b) => b.customer_id)).size,
      revenuePaise: done.reduce((s, b) => s + b.price_paise, 0),
      cancelled: mine.filter((b) => b.status === "cancelled").length,
      noShow: mine.filter((b) => b.status === "no_show").length,
      upcoming: mine.filter(
        (b) =>
          (b.status === "pending" || b.status === "confirmed") &&
          new Date(b.start_at).getTime() > now.getTime(),
      ).length,
      services: serviceLines(done),
      tipsPaise: tips.filter((t) => t.staff_id === id).reduce((s, t) => s + t.amount_paise, 0),
      ...(() => {
        const mineR = reviews.filter((r) => r.staff_id === id);
        const out5 = mineR.map((r) => (r.rating_scale === "ten" ? r.rating / 2 : r.rating));
        return {
          rating: out5.length ? Math.round((out5.reduce((a, b) => a + b, 0) / out5.length) * 10) / 10 : null,
          reviews: mineR.length,
        };
      })(),
    };
  });
  lines.sort((a, b) => b.revenuePaise - a.revenuePaise || b.completed - a.completed);

  const dayMap = new Map<string, DayLine>();
  for (let d = range.from; d <= range.to; d = addDaysToDateString(d, 1)) {
    dayMap.set(d, { date: d, completed: 0, revenuePaise: 0 });
    if (dayMap.size > 366) break;
  }
  for (const b of completed) {
    const line = dayMap.get(istDay(b.start_at));
    if (line) {
      line.completed += 1;
      line.revenuePaise += b.price_paise;
    }
  }

  const active = lines.filter((l) => l.completed > 0);
  const pick = (key: "completed" | "revenuePaise") =>
    active.length ? active.reduce((best, l) => (l[key] > best[key] ? l : best)) : null;

  return {
    range,
    staff: lines,
    services: serviceLines(completed),
    days: [...dayMap.values()],
    totals: {
      completed: completed.length,
      customers: new Set(completed.map((b) => b.customer_id)).size,
      revenuePaise: completed.reduce((s, b) => s + b.price_paise, 0),
      cancelled: inRange.filter((b) => b.status === "cancelled").length,
      noShow: inRange.filter((b) => b.status === "no_show").length,
      tipsPaise: tips.reduce((s, t) => s + t.amount_paise, 0),
    },
    topByServices: pick("completed"),
    topByRevenue: pick("revenuePaise"),
  };
}

/** CSV of the per-employee lines, for owners who want to download the report. */
export function staffReportCsv(report: StaffReport): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    "Employee",
    "Employee ID",
    "Services completed",
    "Customers served",
    "Revenue (INR)",
    "Cancelled",
    "No-shows",
    "Upcoming",
    "Tips (INR)",
    "Rating (of 5)",
  ];
  const rows = report.staff.map((l) => [
    l.name,
    l.staffId,
    l.completed,
    l.customers,
    (l.revenuePaise / 100).toFixed(2),
    l.cancelled,
    l.noShow,
    l.upcoming,
    (l.tipsPaise / 100).toFixed(2),
    l.rating ?? "",
  ]);
  return [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}

export type Granularity = "day" | "week" | "month";

/** Group daily lines into weeks (starting Monday) or calendar months. */
export function rollupDays(days: DayLine[], by: Granularity): DayLine[] {
  if (by === "day") return days;
  const map = new Map<string, DayLine>();
  for (const d of days) {
    let key = d.date.slice(0, 7);
    if (by === "week") {
      const [y = 1970, m = 1, day = 1] = d.date.split("-").map(Number);
      const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
      key = addDaysToDateString(d.date, -((wd + 6) % 7));
    }
    const line = map.get(key) ?? { date: key, completed: 0, revenuePaise: 0 };
    line.completed += d.completed;
    line.revenuePaise += d.revenuePaise;
    map.set(key, line);
  }
  return [...map.values()];
}
