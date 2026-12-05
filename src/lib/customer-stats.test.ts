import { describe, expect, it } from "vitest";
import { customerStats, timeUntil, type StatBooking } from "./customer-stats";

const salon = (id: string) => ({
  id,
  name: `Salon ${id}`,
  slug: id,
  area: "Indiranagar",
  city: "Bengaluru",
  is_demo: false,
});
const b = (
  status: StatBooking["status"],
  start: string,
  price: number,
  s = "a",
  service = "Haircut",
): StatBooking => ({
  status,
  start_at: start,
  end_at: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
  price_paise: price,
  service_name: service,
  salons: salon(s),
});
const NOW = new Date("2026-12-04T10:00:00Z").getTime();

describe("customerStats", () => {
  it("counts upcoming, completed visits and spending", () => {
    const s = customerStats(
      [
        b("confirmed", "2026-12-06T10:00:00Z", 50000),
        b("pending", "2026-12-01T10:00:00Z", 50000),
        b("completed", "2026-11-01T10:00:00Z", 40000, "a", "Beard trim"),
        b("completed", "2026-11-20T10:00:00Z", 60000, "a", "Haircut"),
        b("completed", "2026-11-25T10:00:00Z", 30000, "b"),
        b("cancelled", "2026-11-26T10:00:00Z", 30000, "b"),
      ],
      NOW,
    );
    expect(s.upcoming).toBe(1);
    expect(s.completed).toBe(3);
    expect(s.spentPaise).toBe(130000);
    expect(s.cancelled).toBe(1);
    expect(s.favourite?.id).toBe("a");
    expect(s.favourite?.visits).toBe(2);
    expect(s.recentSalons.map((r) => r.id)).toEqual(["b", "a"]);
    expect(s.recentSalons[1]?.lastService).toBe("Haircut");
  });

  it("handles no bookings", () => {
    expect(customerStats([], NOW)).toMatchObject({
      upcoming: 0,
      completed: 0,
      spentPaise: 0,
      favourite: null,
    });
  });
});

describe("timeUntil", () => {
  it("describes the wait in plain words", () => {
    expect(timeUntil("2026-12-04T10:20:00Z", NOW)).toBe("in 20 min");
    expect(timeUntil("2026-12-04T15:00:00Z", NOW)).toBe("in 5 hours");
    expect(timeUntil("2026-12-05T10:00:00Z", NOW)).toBe("tomorrow");
    expect(timeUntil("2026-12-08T10:00:00Z", NOW)).toBe("in 4 days");
  });
});
