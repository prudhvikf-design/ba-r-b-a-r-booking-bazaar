import { describe, expect, it } from "vitest";
import { salonReadiness, type ReadinessInput } from "./salon-readiness";

const complete: ReadinessInput = {
  cover_image: "demo:1",
  description: "Classic cuts and beard trims in a calm studio.",
  phone: "9876543210",
  services: [{ is_active: true }],
  staff: [{ is_active: true }],
  salon_hours: [{ is_closed: false }],
};

describe("salonReadiness", () => {
  it("marks a complete salon as ready", () => {
    const r = salonReadiness(complete);
    expect(r.ready).toBe(true);
    expect(r.done).toBe(r.total);
  });

  it("lists what a freshly enrolled salon is missing", () => {
    const r = salonReadiness({
      ...complete,
      cover_image: null,
      services: [],
      staff: [{ is_active: false }],
    });
    expect(r.ready).toBe(false);
    expect(r.items.filter((i) => !i.done).map((i) => i.key)).toEqual([
      "photo",
      "services",
      "staff",
    ]);
  });

  it("does not count a salon closed every day as having hours", () => {
    const r = salonReadiness({ ...complete, salon_hours: [{ is_closed: true }] });
    expect(r.items.find((i) => i.key === "hours")?.done).toBe(false);
  });
});
