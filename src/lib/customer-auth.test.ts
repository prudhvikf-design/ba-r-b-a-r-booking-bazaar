import { describe, expect, it } from "vitest";
import { customerRegistrationSchema, normalizeIndianPhone } from "./customer-auth";

describe("Indian mobile numbers", () => {
  it("normalizes valid Indian numbers to E.164", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("+919876543210");
  });

  it("rejects invalid or non-Indian numbers", () => {
    expect(normalizeIndianPhone("1234567890")).toBeNull();
    expect(normalizeIndianPhone("+1 202 555 0123")).toBeNull();
    expect(normalizeIndianPhone("98765")).toBeNull();
  });
});

describe("customer registration", () => {
  it("requires name, email, phone and consent", () => {
    const result = customerRegistrationSchema.safeParse({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "98765 43210",
      termsAccepted: false,
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.some((issue) => issue.path[0] === "termsAccepted")).toBe(true);
  });

  it("returns a normalized phone for a complete valid registration", () => {
    const result = customerRegistrationSchema.parse({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "+91 98765 43210",
      termsAccepted: true,
    });
    expect(result.phone).toBe("+919876543210");
  });
});
