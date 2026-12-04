import { describe, expect, it } from "vitest";
import { dataIssues, signupSeries } from "./backend-checks";

const NOW = new Date("2026-12-04T08:00:00Z");

describe("signupSeries", () => {
  it("splits sign-ups by email and mobile OTP", () => {
    const s = signupSeries(
      [
        { created_at: "2026-12-04T05:00:00Z", email: "a@b.com" },
        { created_at: "2026-12-04T06:00:00Z", email: "p919876543210@phone.barbar.invalid" },
        { created_at: "2026-10-01T06:00:00Z", email: "old@b.com" },
      ],
      NOW,
    );
    expect(s.series).toHaveLength(30);
    expect(s.series.at(-1)).toEqual({ date: "2026-12-04", email: 1, phone: 1 });
    expect(s.last30).toBe(2);
    expect(s.phoneTotal).toBe(1);
    expect(s.emailTotal).toBe(2);
  });
});

describe("dataIssues", () => {
  it("flags stale requests, slow approvals and empty salons", () => {
    const issues = dataIssues(
      [
        { id: "1", start_at: "2026-12-03T05:00:00Z", status: "pending", salons: { name: "Kesh" } },
        { id: "2", start_at: "2026-12-05T05:00:00Z", status: "pending" },
      ],
      [
        {
          id: "s1",
          name: "New Cuts",
          status: "pending",
          created_at: "2026-11-25T00:00:00Z",
          is_demo: false,
        },
        {
          id: "s2",
          name: "Empty Salon",
          status: "active",
          created_at: "2026-11-01T00:00:00Z",
          is_demo: false,
        },
        {
          id: "s3",
          name: "Busy Salon",
          status: "active",
          created_at: "2026-11-01T00:00:00Z",
          is_demo: false,
        },
      ],
      new Set(["s3"]),
      NOW.getTime(),
    );
    expect(issues.map((i) => i.key)).toEqual(["stale-pending", "slow-approval", "no-services"]);
    expect(issues[0]?.title).toMatch(/^1 booking request never/);
    expect(issues[2]?.detail).toMatch(/Empty Salon/);
  });

  it("returns nothing when all is well", () => {
    expect(dataIssues([], [], new Set(), NOW.getTime())).toEqual([]);
  });
});
