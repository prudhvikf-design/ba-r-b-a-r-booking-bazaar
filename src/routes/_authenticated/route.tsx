import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { accountKind, canOpen, homeFor } from "@/lib/access";
import type { AppRole } from "@/lib/types";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      throw redirect({ to: "/auth", search: { mode: "signin", redirect: location.href } });
    }
    // Customers see only the customer side, owners only their salon dashboard,
    // admins everything. Data access is enforced again by the database.
    const { data: rows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user.id);
    const kind = accountKind(((rows ?? []) as { role: AppRole }[]).map((r) => r.role));
    if (!canOpen(kind, location.pathname)) throw redirect({ to: homeFor(kind), replace: true });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
