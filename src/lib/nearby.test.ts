import { describe, expect, it } from "vitest";
import { matchCity } from "./nearby";

describe("matchCity", () => {
  const cities = ["Bengaluru", "Mumbai", "Hyderabad"];
  it("matches aliases and district names", () => {
    expect(matchCity(["Bangalore"], cities)).toBe("Bengaluru");
    expect(matchCity([undefined, "Bengaluru Urban"], cities)).toBe("Bengaluru");
    expect(matchCity(["Mumbai Suburban"], cities)).toBe("Mumbai");
    expect(matchCity(["Hyderabad District"], cities)).toBe("Hyderabad");
  });
  it("returns null when no salons are in that city", () => {
    expect(matchCity(["Jaipur"], cities)).toBeNull();
  });
});
