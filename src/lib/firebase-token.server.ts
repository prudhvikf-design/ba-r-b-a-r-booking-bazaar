// Server-only: verifies a Firebase phone ID token and returns the Indian mobile number it proves.
import { createRemoteJWKSet, jwtVerify } from "jose";

const jwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

export async function verifyFirebasePhoneToken(idToken: string): Promise<string> {
  const projectId = process.env["FIREBASE_PROJECT_ID"] ?? process.env["VITE_FIREBASE_PROJECT_ID"];
  if (!projectId) throw new Error("Mobile OTP isn't switched on yet. Please use email for now.");
  try {
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
      maxTokenAge: "10m",
    });
    const claim = payload["phone_number"];
    if (typeof claim !== "string" || !/^\+91[6-9]\d{9}$/.test(claim)) throw new Error("bad phone");
    return claim;
  } catch {
    throw new Error("Could not verify your mobile number. Please request a new code.");
  }
}
