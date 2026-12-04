import { describe, expect, it } from "vitest";
import { salonInsights, type InsightBooking } from "./salon-insights";

const row = (
  start_at: string,
  status: InsightBooking["status"],
  price = 50000,
  service = "Haircut",
  staff = "Ravi",
): InsightBooking => ({
  start_at,
  status,
  price_paise: price,
  service_name: service,
  staff: { name: staff },
});
const NOW = new Date("2026-12-04T08:00:00Z");

describe("salonInsights", () => {
  const rows = [
    row("2026-12-01T05:00:00Z", "completed", 50000),
    row("2026-12-02T05:00:00Z", "completed", 90000, "Hair colour", "Priya"),
    row("2026-12-03T05:00:00Z", "no_show"),
    row("2026-12-03T06:00:00Z", "cancelled"),
    row("2026-11-30T05:00:00Z", "completed", 30000),
    // 20:00 UTC on 3 Dec is 4 Dec in IST
    row("2026-12-03T20:00:00Z", "confirmed"),
  ];
  const s = salonInsights(rows, NOW);

  it("counts only completed December visits as this month's earnings", () => {
    expect(s.monthEarningsPaise).toBe(140000);
    expect(s.monthCompleted).toBe(2);
  });
  it("computes no-show and cancellation rates", () => {
    expect(s.noShowRate).toBeCloseTo(1 / 4);
    expect(s.cancelRate).toBeCloseTo(1 / 6);
  });
  it("builds a 30-day series in IST, oldest first", () => {
    expect(s.daily).toHaveLength(30);
    expect(s.daily.at(-1)).toEqual({ date: "2026-12-04", earningsPaise: 0, bookings: 1 });
    expect(s.daily.find((d) => d.date === "2026-12-02")?.earningsPaise).toBe(90000);
  });
  it("ranks services by earnings and staff by visits", () => {
    expect(s.topServices[0]?.name).toBe("Hair colour");
    expect(s.topStaff[0]).toEqual({ name: "Ravi", count: 2 });
  });
});
