import { describe, expect, it } from "vitest";
import { composeBookingNotes, freeTextBudget } from "./booking-notes";

describe("booking notes", () => {
  it("always states the payment choice", () => {
    expect(composeBookingNotes({ payment: "upi", finishBy: "", notes: "  " })).toBe("Payment: UPI");
  });

  it("adds finish time and the customer's words", () => {
    expect(
      composeBookingNotes({ payment: "cash", finishBy: "18:30", notes: "Short on the sides" }),
    ).toBe("Payment: Cash\nMust finish by: 6:30 pm\nShort on the sides");
    expect(composeBookingNotes({ payment: "cash", finishBy: "00:05", notes: "" })).toContain(
      "12:05 am",
    );
  });

  it("ignores an invalid time and stays within 500 characters", () => {
    expect(composeBookingNotes({ payment: "cash", finishBy: "25:00", notes: "" })).toBe(
      "Payment: Cash",
    );
    const long = composeBookingNotes({ payment: "pay_at_salon", finishBy: "", notes: "x".repeat(600) });
    expect(long.length).toBe(500);
    expect(freeTextBudget({ payment: "upi", finishBy: "" })).toBe(500 - "Payment: UPI".length - 1);
  });
});
