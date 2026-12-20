import { z } from "zod";

/** Accept common Indian formats and return the E.164 number required by auth. */
export function normalizeIndianPhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  if (trimmed.startsWith("+") && !trimmed.startsWith("+91")) return null;
  return `+91${national}`;
}

export const indianPhoneSchema = z
  .string()
  .trim()
  .max(20, "Enter a valid Indian mobile number")
  .refine((value) => normalizeIndianPhone(value) !== null, "Enter a valid Indian mobile number")
  .transform((value) => normalizeIndianPhone(value)!);

export const customerEmailSchema = z.string().trim().email("Enter a valid email").max(255);

export const customerRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(100),
  email: customerEmailSchema,
  phone: indianPhoneSchema,
  termsAccepted: z.boolean().refine((value) => value, "Please accept the terms and privacy notice"),
});

export const emailSignupSchema = customerRegistrationSchema.extend({
  password: z.string().min(8, "At least 8 characters").max(72),
});

export function validationErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  error.issues.forEach((issue) => {
    errors[String(issue.path[0])] = issue.message;
  });
  return errors;
}

export const SMS_UNAVAILABLE =
  "Mobile OTP is not switched on yet. Please use Email OTP for now — it works the same way.";

/** Sign-in with a code for an email or number that has no account yet. */
export function isNoAccountError(message: string): boolean {
  return /signups? not allowed|user not found/i.test(message);
}

export function codeRequestError(kind: "email" | "phone", message: string): string {
  if (
    kind === "phone" &&
    /unsupported.*provider|provider.*(disabled|not enabled|unsupported)|phone.*(disabled|not enabled)|otp_disabled|signups? not allowed/i.test(
      message,
    )
  ) {
    return SMS_UNAVAILABLE;
  }
  if (/rate limit|too many|security purposes|after \d+ seconds/i.test(message)) {
    return "Please wait a minute before asking for another code.";
  }
  if (/sending.*(sms|email)|smtp|twilio/i.test(message)) {
    return kind === "email"
      ? "We couldn't send the email just now. Please try again in a moment."
      : "We couldn't send the SMS just now. Please try again or use Email OTP.";
  }
  return message;
}

export function codeVerifyError(message: string): string {
  if (/expired|invalid|otp/i.test(message)) {
    return "That code is wrong or has expired. Check it, or tap Resend code.";
  }
  return message;
}

/**
 * Accounts sign in with mobile number and password. Supabase password sign-in needs an
 * email, so each mobile number maps to a private login address that never receives mail.
 */
export const PHONE_LOGIN_DOMAIN = "phone.barbar.app";

export function phoneLoginEmail(phone: string): string | null {
  const e164 = normalizeIndianPhone(phone);
  return e164 ? `${e164.slice(1)}@${PHONE_LOGIN_DOMAIN}` : null;
}

/** Accept either a mobile number or an email as the sign-in name. */
export function loginEmailFor(username: string): string | null {
  const value = username.trim().toLowerCase();
  if (value.includes("@")) return customerEmailSchema.safeParse(value).success ? value : null;
  return phoneLoginEmail(value);
}

export const simpleRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(100),
  phone: indianPhoneSchema,
  password: z.string().min(6, "At least 6 characters").max(72),
});
