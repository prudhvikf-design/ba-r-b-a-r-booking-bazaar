import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { phoneAccountEmail } from "@/lib/otp";

const input = z.object({
  idToken: z.string().min(20).max(4096),
  fullName: z.string().trim().max(100).optional(),
});

/**
 * Exchanges a Firebase phone ID token for a one-time BaRbaR sign-in token.
 * The phone number comes only from the verified Firebase token, never from the client.
 */
export const exchangeFirebasePhoneToken = createServerFn({ method: "POST" })
  .validator((data: unknown) => input.parse(data))
  .handler(async ({ data }) => {
    const projectId = process.env["FIREBASE_PROJECT_ID"] ?? process.env["VITE_FIREBASE_PROJECT_ID"];
    if (!projectId) throw new Error("Mobile OTP isn't switched on yet. Please use email for now.");

    const { createRemoteJWKSet, jwtVerify } = await import("jose");
    const jwks = createRemoteJWKSet(
      new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
    );
    let phone: string;
    try {
      const { payload } = await jwtVerify(data.idToken, jwks, {
        issuer: `https://securetoken.google.com/${projectId}`,
        audience: projectId,
        algorithms: ["RS256"],
        maxTokenAge: "10m",
      });
      const claim = payload["phone_number"];
      if (typeof claim !== "string" || !/^\+91[6-9]\d{9}$/.test(claim)) throw new Error("bad phone");
      phone = claim;
    } catch {
      throw new Error("Could not verify your mobile number. Please request a new code.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = phoneAccountEmail(phone);
    const fullName = data.fullName ?? "";
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone, signup_method: "phone_otp" },
    });
    if (created.error && !/already|exists|registered/i.test(created.error.message)) {
      throw new Error("Could not create your account. Please try again.");
    }

    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) throw new Error("Could not sign you in. Please try again.");
    return { tokenHash, isNew: !created.error };
  });
