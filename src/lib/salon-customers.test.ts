import { describe, expect, it } from "vitest";
import { salonCustomers, type CustomerBooking } from "./salon-customers";

const NOW = new Date("2026-12-04T08:00:00Z").getTime();
const b = (
  customer_id: string,
  start_at: string,
  status: CustomerBooking["status"],
  service = "Haircut",
  notes: string | null = null,
): CustomerBooking => ({
  customer_id,
  start_at,
  status,
  service_name: service,
  price_paise: 50000,
  notes,
  profiles: { full_name: `Name ${customer_id}`, phone: "+919876543210" },
});

describe("salonCustomers", () => {
  const list = salonCustomers(
    [
      b("a", "2026-11-01T05:00:00Z", "completed", "Haircut", "Short on sides"),
      b("a", "2026-11-20T05:00:00Z", "completed", "Beard trim"),
      b("a", "2026-12-10T05:00:00Z", "pending", "Haircut"),
      b("b", "2026-11-25T05:00:00Z", "completed", "Facial"),
      b("c", "2026-12-06T05:00:00Z", "confirmed", "Hair colour"),
      b("c", "2026-11-02T05:00:00Z", "no_show", "Haircut"),
      b("d", "2026-11-28T05:00:00Z", "cancelled"),
    ],
    NOW,
  );

  it("puts customers with the soonest upcoming visit first", () => {
    expect(list.map((c) => c.id)).toEqual(["c", "a", "b", "d"]);
  });
  it("summarises visits, wanted services and notes", () => {
    const a = list.find((c) => c.id === "a")!;
    expect(a.visits).toBe(2);
    expect(a.spentPaise).toBe(100000);
    expect(a.wants).toEqual(["Haircut"]);
    expect(a.services[0]).toEqual({ name: "Haircut", count: 2 });
    expect(a.lastNote).toBe("Short on sides");
    expect(list.find((c) => c.id === "c")!.noShows).toBe(1);
  });
});
