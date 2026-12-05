import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Technical health for the backend dashboard. Admin-only: the role is read from the
 * database as the signed-in user. Returns only yes/no flags for configuration, never values.
 */
export const backendHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || isAdmin !== true) throw new Error("Administrator access required.");

    const t0 = Date.now();
    const db = await context.supabase.from("salons").select("id", { count: "exact", head: true });
    const dbLatencyMs = Date.now() - t0;

    const env = (k: string) => Boolean(process.env[k]);
    return {
      serverTime: new Date().toISOString(),
      runtime:
        typeof process !== "undefined" && process.versions?.node
          ? `Node ${process.versions.node}`
          : "Edge",
      database: { ok: !db.error, latencyMs: dbLatencyMs },
      config: {
        supabaseUrl: env("SUPABASE_URL"),
        serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY"),
        firebasePhone: env("FIREBASE_PROJECT_ID") || env("VITE_FIREBASE_PROJECT_ID"),
      },
    };
  });
