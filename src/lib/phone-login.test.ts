import { describe, expect, it } from "vitest";
import { loginEmailFor, phoneLoginEmail, simpleRegistrationSchema } from "./customer-auth";

describe("phone login", () => {
  it("maps Indian mobile numbers to one login address", () => {
    expect(phoneLoginEmail("7036302901")).toBe("917036302901@phone.barbar.app");
    expect(phoneLoginEmail("+91 70363 02901")).toBe("917036302901@phone.barbar.app");
    expect(phoneLoginEmail("917036302901")).toBe("917036302901@phone.barbar.app");
    expect(phoneLoginEmail("12345")).toBeNull();
  });

  it("accepts a mobile number or an email as the username", () => {
    expect(loginEmailFor("70363 02901")).toBe("917036302901@phone.barbar.app");
    expect(loginEmailFor(" Admin@Example.com ")).toBe("admin@example.com");
    expect(loginEmailFor("not-an-email@")).toBeNull();
  });

  it("validates registration", () => {
    expect(
      simpleRegistrationSchema.safeParse({ fullName: "Rx", phone: "7036302901", password: "secret1" })
        .success,
    ).toBe(true);
    expect(
      simpleRegistrationSchema.safeParse({ fullName: "Rx", phone: "703", password: "secret1" })
        .success,
    ).toBe(false);
  });
});
