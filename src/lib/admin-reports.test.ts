import { describe, expect, it } from "vitest";
import { buildPlatformReport, platformSalonsCsv, type PlatformBooking } from "./admin-reports";

const b = (
  salon_id: string,
  status: string,
  start_at: string,
  price_paise = 10000,
  service_name = "Haircut",
  customer_id = "c1",
): PlatformBooking => ({
  salon_id,
  status,
  start_at,
  created_at: start_at,
  price_paise,
  service_name,
  customer_id,
  staff_id: "s1",
});

const salons = [
  { id: "a", name: "Alpha", city: "Tirupati", owner_id: "o1", rating: 4.5, review_count: 10, status: "active" },
  { id: "b", name: "Beta", city: "Chittoor", owner_id: "o2", rating: null, review_count: null, status: "pending" },
];
const services = [
  { name: "Haircut", category: "Hair", salon_id: "a" },
  { name: "Facial", category: "Facial", salon_id: "b" },
];

describe("platform report", () => {
  it("ranks salons, services, categories and cities", () => {
    const rows = [
      b("a", "completed", "2026-12-10T05:00:00Z", 20000, "Haircut", "c1"),
      b("a", "cancelled", "2026-12-11T05:00:00Z"),
      b("a", "confirmed", "2026-12-12T05:00:00Z"),
      b("b", "completed", "2026-12-10T05:00:00Z", 90000, "Facial", "c2"),
      b("b", "completed", "2026-10-10T05:00:00Z", 90000, "Facial", "c2"), // outside
    ];
    const r = buildPlatformReport(rows, salons, services, { from: "2026-12-01", to: "2026-12-20" });
    expect(r.totals).toMatchObject({
      bookings: 4,
      completed: 2,
      cancelled: 1,
      customers: 2,
      revenuePaise: 110000,
      activeSalons: 1,
      pendingSalons: 1,
    });
    expect(r.mostBookedSalon!.name).toBe("Alpha");
    expect(r.topRevenueSalon!.name).toBe("Beta");
    expect(r.mostPopularService!.key).toBe("Haircut");
    expect(r.categories.map((c) => c.key)).toEqual(["Hair", "Facial"]);
    expect(r.cities[0]).toMatchObject({ key: "Tirupati", bookings: 3, completed: 1 });
    expect(r.cityCategories[0]!.key).toBe("Tirupati · Hair");
    expect(r.days).toHaveLength(20);
  });

  it("labels unknown services as Other", () => {
    const r = buildPlatformReport([b("a", "completed", "2026-12-10T05:00:00Z", 1, "Mystery")], salons, services, {
      from: "2026-12-10",
      to: "2026-12-10",
    });
    expect(r.categories[0]!.key).toBe("Other");
  });

  it("exports salon CSV", () => {
    const r = buildPlatformReport([], salons, services, { from: "2026-12-10", to: "2026-12-10" });
    expect(platformSalonsCsv(r).split("\n")).toHaveLength(3);
  });
});
