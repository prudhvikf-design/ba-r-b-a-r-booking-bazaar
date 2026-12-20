import { describe, expect, it } from "vitest";
import { istDate, istDayEnd, istDayStart, offerBadge, offerPricePaise } from "./offers";

const o = (p: number | null, a: number | null, s: number | null) => ({
  discount_percent: p,
  discount_paise: a,
  promotional_price_paise: s,
});

describe("offers", () => {
  it("labels each kind of discount", () => {
    expect(offerBadge(o(20, null, null))).toBe("20% off");
    expect(offerBadge(o(null, 5000, null))).toContain("50");
    expect(offerBadge(o(null, null, 19900))).toContain("Now");
  });

  it("computes the offer price without going below zero or above the price", () => {
    expect(offerPricePaise(o(20, null, null), 50000)).toBe(40000);
    expect(offerPricePaise(o(null, 70000, null), 50000)).toBe(0);
    expect(offerPricePaise(o(null, null, 60000), 50000)).toBe(50000);
    expect(offerPricePaise(o(null, null, 19900), 50000)).toBe(19900);
  });

  it("uses India day boundaries", () => {
    expect(istDayStart("2026-12-20")).toBe("2026-12-19T18:30:00.000Z");
    expect(istDayEnd("2026-12-20")).toBe("2026-12-20T18:29:59.000Z");
    expect(istDate("2026-12-19T18:30:00.000Z")).toBe("2026-12-20");
  });
});
