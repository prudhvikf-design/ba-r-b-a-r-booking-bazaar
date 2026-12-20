import { describe, expect, it } from "vitest";
import {
  buildStaffReport,
  rollupDays,
  rangeForPeriod,
  rangeToUtcBounds,
  staffReportCsv,
  type ReportBooking,
} from "./staff-report";

const b = (
  staff_id: string,
  status: string,
  start_at: string,
  price_paise = 10000,
  service_name = "Haircut",
  customer_id = "c1",
): ReportBooking => ({ staff_id, status, start_at, price_paise, service_name, customer_id });

const staff = [
  { id: "s1", name: "Ravi" },
  { id: "s2", name: "Kiran" },
  { id: "s3", name: "Idle" },
];

describe("staff report", () => {
  it("builds ranges ending today", () => {
    expect(rangeForPeriod("today", undefined, "2026-12-20")).toEqual({
      from: "2026-12-20",
      to: "2026-12-20",
    });
    expect(rangeForPeriod("7d", undefined, "2026-12-20").from).toBe("2026-12-14");
    expect(rangeForPeriod("30d", undefined, "2026-12-20").from).toBe("2026-11-21");
    expect(
      rangeForPeriod("custom", { from: "2026-12-10", to: "2026-12-01" }, "2026-12-20"),
    ).toEqual({ from: "2026-12-01", to: "2026-12-10" });
  });

  it("converts India dates to UTC bounds", () => {
    expect(rangeToUtcBounds({ from: "2026-12-01", to: "2026-12-01" })).toEqual({
      startIso: "2026-11-30T18:30:00.000Z",
      endIso: "2026-12-01T18:30:00.000Z",
    });
  });

  it("counts revenue and services from completed bookings per employee", () => {
    const rows = [
      b("s1", "completed", "2026-12-10T05:00:00Z", 30000, "Haircut", "c1"),
      b("s1", "completed", "2026-12-11T05:00:00Z", 20000, "Beard trim", "c1"),
      b("s1", "cancelled", "2026-12-11T06:00:00Z"),
      b("s2", "completed", "2026-12-10T05:00:00Z", 60000, "Facial", "c2"),
      b("s2", "no_show", "2026-12-12T05:00:00Z"),
      b("s2", "completed", "2026-11-01T05:00:00Z", 99900), // outside range
    ];
    const r = buildStaffReport(rows, staff, { from: "2026-12-01", to: "2026-12-20" });
    const ravi = r.staff.find((l) => l.staffId === "s1")!;
    expect(ravi).toMatchObject({ completed: 2, customers: 1, revenuePaise: 50000, cancelled: 1 });
    expect(ravi.services.map((s) => s.service)).toEqual(["Haircut", "Beard trim"]);
    expect(r.staff.find((l) => l.staffId === "s3")!.completed).toBe(0);
    expect(r.totals).toEqual({
      completed: 3,
      customers: 2,
      revenuePaise: 110000,
      cancelled: 1,
      noShow: 1,
      tipsPaise: 0,
    });
    expect(r.topByServices!.name).toBe("Ravi");
    expect(r.topByRevenue!.name).toBe("Kiran");
    expect(r.days).toHaveLength(20);
  });

  it("assigns bookings to India-time days", () => {
    // 20:00 UTC on 30 Nov is 01:30 on 1 Dec in India.
    const r = buildStaffReport([b("s1", "completed", "2026-11-30T20:00:00Z")], staff, {
      from: "2026-12-01",
      to: "2026-12-01",
    });
    expect(r.totals.completed).toBe(1);
  });

  it("has no top performer when nothing was completed", () => {
    const r = buildStaffReport([], staff, { from: "2026-12-01", to: "2026-12-01" });
    expect(r.topByRevenue).toBeNull();
  });

  it("exports CSV with escaping", () => {
    const r = buildStaffReport(
      [b("s1", "completed", "2026-12-10T05:00:00Z", 12345)],
      [{ id: "s1", name: 'Ravi "R", Jr' }],
      { from: "2026-12-10", to: "2026-12-10" },
    );
    const csv = staffReportCsv(r).split("\n");
    expect(csv[1]).toBe('"Ravi ""R"", Jr",s1,1,1,123.45,0,0,0,0.00,');
  });
});

describe("rollupDays", () => {
  it("groups by Monday-start week and by month", () => {
    const days = [
      { date: "2026-11-29", completed: 1, revenuePaise: 100 }, // Sunday
      { date: "2026-11-30", completed: 2, revenuePaise: 200 }, // Monday
      { date: "2026-12-01", completed: 3, revenuePaise: 300 },
    ];
    expect(rollupDays(days, "week").map((d) => [d.date, d.completed])).toEqual([
      ["2026-11-23", 1],
      ["2026-11-30", 5],
    ]);
    expect(rollupDays(days, "month").map((d) => [d.date, d.revenuePaise])).toEqual([
      ["2026-11", 300],
      ["2026-12", 300],
    ]);
  });
});

describe("tips and ratings", () => {
  it("adds tips and averages ratings on a 5-point scale", () => {
    const r = buildStaffReport(
      [b("s1", "completed", "2026-12-10T05:00:00Z")],
      staff,
      { from: "2026-12-01", to: "2026-12-20" },
      new Date("2026-12-20T00:00:00Z"),
      {
        tips: [
          { staff_id: "s1", amount_paise: 5000, created_at: "2026-12-10T06:00:00Z" },
          { staff_id: "s1", amount_paise: 9999, created_at: "2026-11-01T06:00:00Z" },
        ],
        reviews: [
          { staff_id: "s1", rating: 4, rating_scale: "five", created_at: "2026-12-10T06:00:00Z" },
          { staff_id: "s1", rating: 10, rating_scale: "ten", created_at: "2026-12-11T06:00:00Z" },
        ],
      },
    );
    const ravi = r.staff.find((l) => l.staffId === "s1")!;
    expect(ravi.tipsPaise).toBe(5000);
    expect(ravi.rating).toBe(4.5);
    expect(ravi.reviews).toBe(2);
    expect(r.totals.tipsPaise).toBe(5000);
    expect(r.staff.find((l) => l.staffId === "s2")!.rating).toBeNull();
  });
});
