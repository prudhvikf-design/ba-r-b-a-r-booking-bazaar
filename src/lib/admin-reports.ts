import { addDaysToDateString, istDateString } from "@/lib/format";
import type { DateRange } from "@/lib/staff-report";

/** A booking row as the platform reports need it. Money is integer paise. */
export interface PlatformBooking {
  start_at: string;
  created_at: string;
  status: string;
  price_paise: number;
  service_name: string;
  salon_id: string;
  customer_id: string;
  staff_id: string;
}

export interface PlatformSalon {
  id: string;
  name: string;
  city: string;
  owner_id: string;
  rating: number | null;
  review_count: number | null;
  status: string;
}

export interface PlatformService {
  name: string;
  category: string;
  salon_id: string;
}

export interface SalonLine {
  salonId: string;
  name: string;
  city: string;
  bookings: number;
  completed: number;
  cancelled: number;
  customers: number;
  services: number;
  revenuePaise: number;
  rating: number;
  reviews: number;
}

export interface CountLine {
  key: string;
  bookings: number;
  completed: number;
  revenuePaise: number;
}

export interface DayCount {
  date: string;
  bookings: number;
  completed: number;
  revenuePaise: number;
}

export interface PlatformReport {
  range: DateRange;
  totals: {
    bookings: number;
    completed: number;
    cancelled: number;
    customers: number;
    revenuePaise: number;
    activeSalons: number;
    pendingSalons: number;
  };
  salons: SalonLine[];
  services: CountLine[];
  categories: CountLine[];
  cities: CountLine[];
  cityCategories: CountLine[];
  days: DayCount[];
  mostBookedSalon: SalonLine | null;
  topRevenueSalon: SalonLine | null;
  mostPopularService: CountLine | null;
}

const istDay = (iso: string) => istDateString(new Date(iso));

function addTo(map: Map<string, CountLine>, key: string, b: PlatformBooking) {
  const line = map.get(key) ?? { key, bookings: 0, completed: 0, revenuePaise: 0 };
  line.bookings += 1;
  if (b.status === "completed") {
    line.completed += 1;
    line.revenuePaise += b.price_paise;
  }
  map.set(key, line);
}

const sortLines = (m: Map<string, CountLine>) =>
  [...m.values()].sort((a, b) => b.bookings - a.bookings || b.revenuePaise - a.revenuePaise);

/**
 * Platform-wide salon, service, category and city reports for a date range.
 * Bookings are placed by appointment day in India time; revenue counts completed ones.
 */
export function buildPlatformReport(
  bookings: PlatformBooking[],
  salons: PlatformSalon[],
  services: PlatformService[],
  range: DateRange,
): PlatformReport {
  const rows = bookings.filter((b) => {
    const d = istDay(b.start_at);
    return d >= range.from && d <= range.to;
  });
  const salonById = new Map(salons.map((s) => [s.id, s]));
  // Category for a booking: match its service name within its salon.
  const categoryOf = new Map(services.map((s) => [`${s.salon_id}|${s.name}`, s.category]));
  const category = (b: PlatformBooking) =>
    categoryOf.get(`${b.salon_id}|${b.service_name}`) ?? "Other";

  const salonLines: SalonLine[] = salons.map((s) => {
    const mine = rows.filter((b) => b.salon_id === s.id);
    const done = mine.filter((b) => b.status === "completed");
    return {
      salonId: s.id,
      name: s.name,
      city: s.city,
      bookings: mine.length,
      completed: done.length,
      cancelled: mine.filter((b) => b.status === "cancelled").length,
      customers: new Set(done.map((b) => b.customer_id)).size,
      services: new Set(done.map((b) => b.service_name)).size,
      revenuePaise: done.reduce((t, b) => t + b.price_paise, 0),
      rating: Number(s.rating ?? 0),
      reviews: Number(s.review_count ?? 0),
    };
  });
  salonLines.sort((a, b) => b.bookings - a.bookings || b.revenuePaise - a.revenuePaise);

  const svc = new Map<string, CountLine>();
  const cat = new Map<string, CountLine>();
  const city = new Map<string, CountLine>();
  const cityCat = new Map<string, CountLine>();
  for (const b of rows) {
    const c = category(b);
    const cityName = salonById.get(b.salon_id)?.city ?? "Unknown";
    addTo(svc, b.service_name, b);
    addTo(cat, c, b);
    addTo(city, cityName, b);
    addTo(cityCat, `${cityName} · ${c}`, b);
  }

  const days = new Map<string, DayCount>();
  for (let d = range.from; d <= range.to && days.size <= 366; d = addDaysToDateString(d, 1)) {
    days.set(d, { date: d, bookings: 0, completed: 0, revenuePaise: 0 });
  }
  for (const b of rows) {
    const line = days.get(istDay(b.start_at));
    if (!line) continue;
    line.bookings += 1;
    if (b.status === "completed") {
      line.completed += 1;
      line.revenuePaise += b.price_paise;
    }
  }

  const completed = rows.filter((b) => b.status === "completed");
  const withBookings = salonLines.filter((s) => s.bookings > 0);
  const serviceLines = sortLines(svc);

  return {
    range,
    totals: {
      bookings: rows.length,
      completed: completed.length,
      cancelled: rows.filter((b) => b.status === "cancelled").length,
      customers: new Set(rows.map((b) => b.customer_id)).size,
      revenuePaise: completed.reduce((t, b) => t + b.price_paise, 0),
      activeSalons: salons.filter((s) => s.status === "active").length,
      pendingSalons: salons.filter((s) => s.status === "pending").length,
    },
    salons: salonLines,
    services: serviceLines,
    categories: sortLines(cat),
    cities: sortLines(city),
    cityCategories: sortLines(cityCat),
    days: [...days.values()],
    mostBookedSalon: withBookings[0] ?? null,
    topRevenueSalon: withBookings.length
      ? withBookings.reduce((best, s) => (s.revenuePaise > best.revenuePaise ? s : best))
      : null,
    mostPopularService: serviceLines[0] ?? null,
  };
}

/** Salon-wise CSV for admins. */
export function platformSalonsCsv(report: PlatformReport): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    "Salon",
    "Salon ID",
    "City",
    "Bookings",
    "Completed",
    "Cancelled",
    "Customers",
    "Revenue (INR)",
    "Rating",
    "Reviews",
  ];
  const rows = report.salons.map((s) => [
    s.name,
    s.salonId,
    s.city,
    s.bookings,
    s.completed,
    s.cancelled,
    s.customers,
    (s.revenuePaise / 100).toFixed(2),
    s.rating,
    s.reviews,
  ]);
  return [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}
