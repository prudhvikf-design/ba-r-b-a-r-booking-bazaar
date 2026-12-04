import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "./app-settings";

describe("mergeSettings", () => {
  it("uses defaults for a missing row", () => {
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
  it("keeps saved values and fills new ones", () => {
    const s = mergeSettings({ features: { bookingsOpen: false }, announcement: { active: true, text: "Diwali offers!" } });
    expect(s.features).toEqual({ bookingsOpen: false, requirePhoneOtp: true, onlinePayments: false });
    expect(s.announcement).toEqual({ active: true, text: "Diwali offers!", level: "info" });
  });
});
