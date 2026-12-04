import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { phoneAccountEmail } from "@/lib/otp";

const tokenInput = z.object({ idToken: z.string().min(20).max(4096) });
const exchangeInput = tokenInput.extend({ fullName: z.string().trim().max(100).optional() });

/**
 * Exchanges a Firebase phone ID token for a one-time BaRbaR sign-in token.
 * The phone number comes only from the verified Firebase token, never from the client.
 * The verified number is recorded in app_metadata, which users cannot edit themselves.
 */
export const exchangeFirebasePhoneToken = createServerFn({ method: "POST" })
  .validator((data: unknown) => exchangeInput.parse(data))
  .handler(async ({ data }) => {
    const { verifyFirebasePhoneToken } = await import("@/lib/firebase-token.server");
    const phone = await verifyFirebasePhoneToken(data.idToken);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = phoneAccountEmail(phone);
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: data.fullName ?? "", phone, signup_method: "phone_otp" },
      app_metadata: { phone_verified: phone },
    });
    if (created.error && !/already|exists|registered/i.test(created.error.message)) {
      throw new Error("Could not create your account. Please try again.");
    }

    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash || !link.data.user)
      throw new Error("Could not sign you in. Please try again.");
    if (created.error) {
      await supabaseAdmin.auth.admin.updateUserById(link.data.user.id, {
        app_metadata: { ...link.data.user.app_metadata, phone_verified: phone },
      });
    }
    return { tokenHash, isNew: !created.error };
  });

/** Marks the signed-in account's mobile number as verified after a Firebase SMS check. */
export const linkVerifiedPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data, context }) => {
    const { verifyFirebasePhoneToken } = await import("@/lib/firebase-token.server");
    const phone = await verifyFirebasePhoneToken(data.idToken);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: current, error } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (error || !current.user)
      throw new Error("Could not find your account. Please sign in again.");
    const update = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      app_metadata: { ...current.user.app_metadata, phone_verified: phone },
    });
    if (update.error) throw new Error("Could not save your mobile number. Please try again.");
    await supabaseAdmin.from("profiles").update({ phone }).eq("id", context.userId);
    return { phone };
  });
