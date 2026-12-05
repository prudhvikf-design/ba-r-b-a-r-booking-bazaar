import { errorMessage } from "@/lib/errors";

export type OtpChannel = "email" | "phone";

/** Returns an Indian mobile number in E.164 form (+91XXXXXXXXXX), or null if it is not one. */
export function normalizeIndianPhone(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Turns auth provider errors from sending a one-time code into messages a customer can act on. */
export function otpErrorMessage(
  err: unknown,
  channel: OtpChannel,
  mode: "signin" | "signup" | "forgot",
): string {
  const msg = errorMessage(err);
  if (
    channel === "phone" &&
    /phone.*(provider|disabled|not enabled)|unsupported phone|sms/i.test(msg)
  ) {
    return "Mobile OTP isn't switched on yet. Please use email for now.";
  }
  if (mode === "signin" && /signups? not allowed|user not found/i.test(msg)) {
    return "No account found for that address. Choose Register to create one.";
  }
  if (/rate limit|too many|security purposes/i.test(msg)) {
    return "Too many codes requested. Please wait a minute and try again.";
  }
  return msg;
}

const PHONE_ACCOUNT_DOMAIN = "@phone.barbar.invalid";

/** Internal sign-in address for accounts created with mobile OTP. `.invalid` can never receive mail. */
export function phoneAccountEmail(phoneE164: string): string {
  return `p${phoneE164.replace(/\D/g, "")}${PHONE_ACCOUNT_DOMAIN}`;
}

/** What to show people instead of the internal address: the mobile number for phone accounts. */
export function displayContact(email: string | null | undefined): string {
  if (!email) return "";
  if (email.endsWith(PHONE_ACCOUNT_DOMAIN)) {
    const digits = email.slice(1, -PHONE_ACCOUNT_DOMAIN.length);
    return digits.startsWith("91") ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`;
  }
  return email;
}
