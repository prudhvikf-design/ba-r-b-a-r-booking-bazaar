import { describe, expect, it } from "vitest";
import { accountKind, canOpen, homeFor } from "./access";

describe("access", () => {
  it("picks the highest role", () => {
    expect(accountKind(["customer", "salon_owner", "admin"])).toBe("admin");
    expect(accountKind(["salon_owner"])).toBe("owner");
    expect(accountKind(["customer", "salon_owner"])).toBe("owner");
    expect(accountKind([])).toBe("customer");
  });

  it("sends each account to its own dashboard", () => {
    expect(homeFor("admin")).toBe("/admin");
    expect(homeFor("owner")).toBe("/owner");
    expect(homeFor("customer")).toBe("/home");
  });

  it("keeps customers and owners on their own side", () => {
    expect(canOpen("customer", "/home")).toBe(true);
    expect(canOpen("customer", "/book/some-salon")).toBe(true);
    expect(canOpen("customer", "/bookings/123")).toBe(true);
    expect(canOpen("customer", "/owner")).toBe(false);
    expect(canOpen("customer", "/admin")).toBe(false);
    expect(canOpen("owner", "/owner")).toBe(true);
    expect(canOpen("owner", "/profile")).toBe(true);
    expect(canOpen("owner", "/home")).toBe(false);
    expect(canOpen("owner", "/bookings")).toBe(false);
    expect(canOpen("owner", "/admin")).toBe(false);
    expect(canOpen("owner", "/ownerx")).toBe(false);
    expect(canOpen("admin", "/home")).toBe(true);
    expect(canOpen("admin", "/owner")).toBe(true);
  });
});
