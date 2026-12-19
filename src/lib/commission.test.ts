import { describe, expect, it } from "vitest";
import {
  commissionBySalon,
  commissionPaise,
  completedMonths,
  monthKey,
  monthLabel,
  sumTotals,
  type CommissionBooking,
} from "./commission";

const b = (salon_id: string, price_paise: number, status: string, start_at: string) =>
  ({ salon_id, price_paise, status, start_at }) satisfies CommissionBooking;

describe("commission", () => {
  it("is 10% of the price, rounded to whole paise", () => {
    expect(commissionPaise(50000)).toBe(5000);
    expect(commissionPaise(49999)).toBe(5000);
    expect(commissionPaise(0)).toBe(0);
  });

  it("counts only completed bookings", () => {
    const rows = [
      b("a", 50000, "completed", "2026-12-01T05:00:00Z"),
      b("a", 30000, "cancelled", "2026-12-02T05:00:00Z"),
      b("a", 30000, "no_show", "2026-12-02T05:00:00Z"),
      b("a", 30000, "confirmed", "2026-12-03T05:00:00Z"),
      b("b", 20000, "completed", "2026-11-03T05:00:00Z"),
    ];
    const by = commissionBySalon(rows);
    expect(by.get("a")).toEqual({ bookings: 1, revenuePaise: 50000, commissionPaise: 5000 });
    expect(by.get("b")).toEqual({ bookings: 1, revenuePaise: 20000, commissionPaise: 2000 });
    expect(sumTotals(by.values()).commissionPaise).toBe(7000);
  });

  it("filters by month in India time", () => {
    // 20:00 UTC on 30 Nov is 01:30 on 1 Dec in India.
    expect(monthKey("2026-11-30T20:00:00Z")).toBe("2026-12");
    const rows = [
      b("a", 10000, "completed", "2026-11-30T20:00:00Z"),
      b("a", 10000, "completed", "2026-11-10T05:00:00Z"),
    ];
    expect(commissionBySalon(rows, "2026-12").get("a")?.bookings).toBe(1);
    expect(completedMonths(rows)).toEqual(["2026-12", "2026-11"]);
    expect(monthLabel("2026-12")).toMatch(/Dec/);
  });
});
