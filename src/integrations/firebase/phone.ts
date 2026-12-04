// Firebase is used only to send and check SMS codes (free tier: first 10 SMS a day).
// After Firebase confirms the number, the server exchanges its ID token for a normal
// BaRbaR (Supabase) session, so roles and row-level security work as before.
import type { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";

const config = {
  apiKey: import.meta.env["VITE_FIREBASE_API_KEY"] as string | undefined,
  authDomain: import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"] as string | undefined,
  projectId: import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined,
  appId: import.meta.env["VITE_FIREBASE_APP_ID"] as string | undefined,
};

export const firebasePhoneEnabled = Boolean(config.apiKey && config.authDomain && config.projectId);

let verifier: RecaptchaVerifier | null = null;

async function firebaseAuth() {
  const [{ initializeApp, getApps }, authMod] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: config.apiKey!,
      authDomain: config.authDomain!,
      projectId: config.projectId!,
      ...(config.appId ? { appId: config.appId } : {}),
    });
  const auth = authMod.getAuth(app);
  auth.languageCode = "en";
  return { auth, authMod };
}

/** Sends an SMS code. `recaptchaContainerId` must be an element on the page (the check is invisible). */
export async function sendFirebaseSmsCode(phoneE164: string, recaptchaContainerId: string): Promise<ConfirmationResult> {
  if (!firebasePhoneEnabled) throw new Error("Mobile OTP isn't switched on yet. Please use email for now.");
  const { auth, authMod } = await firebaseAuth();
  verifier?.clear();
  verifier = new authMod.RecaptchaVerifier(auth, recaptchaContainerId, { size: "invisible" });
  try {
    return await authMod.signInWithPhoneNumber(auth, phoneE164, verifier);
  } catch (err) {
    verifier.clear();
    verifier = null;
    throw new Error(firebaseErrorMessage(err));
  }
}

/** Checks the SMS code and returns a short-lived Firebase ID token for the server to verify. */
export async function confirmFirebaseSmsCode(confirmation: ConfirmationResult, code: string): Promise<string> {
  try {
    const cred = await confirmation.confirm(code);
    const token = await cred.user.getIdToken();
    const { auth } = await firebaseAuth();
    await auth.signOut(); // BaRbaR keeps its own session; Firebase was only needed for the SMS check.
    return token;
  } catch (err) {
    throw new Error(firebaseErrorMessage(err));
  }
}

export function firebaseErrorMessage(err: unknown): string {
  const code = typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
  switch (code) {
    case "auth/invalid-verification-code":
      return "That code is not right. Check the SMS and try again.";
    case "auth/code-expired":
      return "That code has expired. Request a new one.";
    case "auth/too-many-requests":
    case "auth/quota-exceeded":
      return "Too many codes requested today. Please use email, or try again later.";
    case "auth/invalid-phone-number":
      return "Enter a valid 10-digit Indian mobile number";
    case "auth/operation-not-allowed":
    case "auth/billing-not-enabled":
      return "Mobile OTP isn't switched on yet. Please use email for now.";
    default:
      return err instanceof Error ? err.message : "Could not verify your mobile number. Please try again.";
  }
}
