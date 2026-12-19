import { describe, expect, it } from "vitest";
import { categoryCounts, cleanCategory, slugify } from "./admin-manage";

describe("admin helpers", () => {
  it("makes database-safe slugs", () => {
    expect(slugify("Style Studio — Banjara Hills")).toBe("style-studio-banjara-hills");
    expect(slugify("!!")).toBe("salon");
    expect(slugify("a".repeat(200)).length).toBeLessThanOrEqual(120);
  });

  it("counts categories A–Z", () => {
    expect(
      categoryCounts([{ category: "Hair" }, { category: "Beard" }, { category: "Hair" }]),
    ).toEqual([
      { name: "Beard", count: 1 },
      { name: "Hair", count: 2 },
    ]);
  });

  it("tidies typed categories", () => {
    expect(cleanCategory("  bridal   makeup ")).toBe("Bridal makeup");
    expect(cleanCategory("x")).toBeNull();
  });
});
