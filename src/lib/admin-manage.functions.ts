import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeIndianPhone } from "@/lib/customer-auth";
import { slugify } from "@/lib/admin-manage";

/**
 * Admin-only actions that need the service role (creating salons for others,
 * editing, suspending or deleting customer accounts). Every handler first checks
 * the caller's admin role in the database with the caller's own token.
 */
async function assertAdmin(context: {
  supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => unknown };
  userId: string;
}) {
  const { data, error } = (await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  })) as { data: boolean | null; error: unknown };
  if (error || data !== true) throw new Error("Only an administrator can do this.");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const phoneSchema = z
  .string()
  .trim()
  .refine((v) => normalizeIndianPhone(v) !== null, "Enter a valid Indian mobile number")
  .transform((v) => normalizeIndianPhone(v)!);

const createSalonInput = z.object({
  name: z.string().trim().min(2, "Enter the salon name").max(120),
  city: z.string().trim().min(2, "Enter the city").max(60),
  area: z.string().trim().min(2, "Enter the area").max(80),
  addressLine: z.string().trim().min(3, "Enter the street address").max(250),
  phone: phoneSchema,
  ownerId: z.string().uuid().nullable(),
  activate: z.boolean(),
});

export const adminCreateSalon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof createSalonInput>) => createSalonInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const base = slugify(`${data.name}-${data.area}`);
    let slug = base;
    for (let n = 1; ; n++) {
      const { data: taken, error } = await db.from("salons").select("id").eq("slug", slug);
      if (error) throw new Error(error.message);
      if (!taken?.length) break;
      slug = `${base}-${n}`;
    }
    const { data: salon, error } = await db
      .from("salons")
      .insert({
        name: data.name,
        slug,
        city: data.city,
        area: data.area,
        address_line: data.addressLine,
        phone: data.phone,
        owner_id: data.ownerId,
        status: data.activate ? "active" : "pending",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const hours = Array.from({ length: 7 }, (_, weekday) => ({
      salon_id: salon.id,
      weekday,
      is_closed: false,
      open_time: "10:00",
      close_time: weekday === 0 ? "18:00" : "20:00",
    }));
    const { error: hoursError } = await db.from("salon_hours").insert(hours);
    if (hoursError) throw new Error(hoursError.message);
    if (data.ownerId) {
      // Roles change only through the admin-checked function, run as the admin.
      const { error: roleError } = await context.supabase.rpc("admin_set_role", {
        _user_id: data.ownerId,
        _role: "salon_owner",
        _grant: true,
      });
      if (roleError) throw new Error(roleError.message);
    }
    return { id: salon.id, slug };
  });

const customerIdInput = z.object({ id: z.string().uuid() });

async function assertNotAdminTarget(context: { userId: string }, id: string) {
  if (id === context.userId) throw new Error("You can't change your own account here.");
  const db = await admin();
  const { data, error } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", id)
    .eq("role", "admin");
  if (error) throw new Error(error.message);
  if (data?.length) throw new Error("Remove the admin role first.");
}

const updateCustomerInput = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2, "Enter a name").max(100),
  phone: z.union([z.literal(""), phoneSchema]),
});

export const adminUpdateCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof updateCustomerInput>) => updateCustomerInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { error } = await db
      .from("profiles")
      .update({ full_name: data.fullName, phone: data.phone || null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminSetCustomerSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; suspended: boolean }) =>
    customerIdInput.extend({ suspended: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await assertNotAdminTarget(context, data.id);
    const db = await admin();
    const { error } = await db.auth.admin.updateUserById(data.id, {
      ban_duration: data.suspended ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => customerIdInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await assertNotAdminTarget(context, data.id);
    const db = await admin();
    const { error } = await db.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const resetLinkInput = z.object({ userId: z.string().uuid(), origin: z.string().url() });

/**
 * One-time password reset link for any account, for the admin to send by WhatsApp or SMS.
 * Mobile accounts have no inbox, so this replaces "email me a reset link".
 */
export const adminPasswordResetLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof resetLinkInput>) => resetLinkInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: user, error: userErr } = await db.auth.admin.getUserById(data.userId);
    if (userErr || !user.user?.email) throw new Error("Account not found");
    const origin = new URL(data.origin).origin;
    const { data: link, error } = await db.auth.admin.generateLink({
      type: "recovery",
      email: user.user.email,
      options: { redirectTo: `${origin}/reset-password` },
    });
    if (error || !link.properties?.action_link) throw new Error(error?.message ?? "Could not create link");
    return { link: link.properties.action_link };
  });
