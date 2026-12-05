import { describe, expect, it } from "vitest";
import { displayContact, normalizeIndianPhone, otpErrorMessage, phoneAccountEmail } from "./otp";

describe("normalizeIndianPhone", () => {
  it("accepts common ways of writing an Indian mobile number", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("+919876543210");
  });

  it("rejects numbers that are not Indian mobiles", () => {
    expect(normalizeIndianPhone("12345 67890")).toBeNull();
    expect(normalizeIndianPhone("98765")).toBeNull();
    expect(normalizeIndianPhone("")).toBeNull();
  });
});

describe("otpErrorMessage", () => {
  it("explains when SMS is not configured", () => {
    expect(otpErrorMessage({ message: "Unsupported phone provider" }, "phone", "signin")).toMatch(
      /use email/,
    );
  });
  it("points unknown sign-ins to registration", () => {
    expect(otpErrorMessage({ message: "Signups not allowed for otp" }, "email", "signin")).toMatch(
      /Register/,
    );
  });
  it("explains rate limits", () => {
    expect(otpErrorMessage({ message: "email rate limit exceeded" }, "email", "signup")).toMatch(
      /wait/,
    );
  });
});

describe("phone accounts", () => {
  it("shows the mobile number instead of the internal address", () => {
    const email = phoneAccountEmail("+919876543210");
    expect(email).toBe("p919876543210@phone.barbar.invalid");
    expect(displayContact(email)).toBe("+91 98765 43210");
    expect(displayContact("a@b.com")).toBe("a@b.com");
    expect(displayContact(null)).toBe("");
  });
});
