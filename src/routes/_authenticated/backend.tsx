import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Database, Info, RefreshCw, Server, Settings2, UserPlus, XCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { firebasePhoneEnabled } from "@/integrations/firebase/phone";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ErrorState, ListSkeleton } from "@/components/states";
import { LiveControls } from "@/components/backend/live-controls";
import { verifyAdminAccess } from "@/lib/admin.functions";
import { backendHealth } from "@/lib/backend.functions";
import { dataIssues, signupSeries } from "@/lib/backend-checks";

export const Route = createFileRoute("/_authenticated/backend")({
  ssr: false,
  beforeLoad: async () => {
    const result = await verifyAdminAccess().catch(() => ({ isAdmin: false }));
    if (!result.isAdmin) throw redirect({ to: "/admin/login" });
  },
  head: () => ({
    meta: [
      { title: "Backend — BaRbaR" },
      { name: "description", content: "BaRbaR system health, sign-ups and data checks." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BackendPage,
});

const signupChart = {
  email: { label: "Email or Google", color: "var(--primary)" },
  phone: { label: "Mobile OTP", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

function BackendPage() {
  const health = useQuery({
    queryKey: ["backend", "health"],
    queryFn: async () => {
      const t0 = performance.now();
      const h = await backendHealth();
      return { ...h, roundTripMs: Math.round(performance.now() - t0) };
    },
    refetchInterval: 60_000,
  });
  const users = useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_users");
      if (error) throw error;
      return data ?? [];
    },
  });
  const checks = useQuery({
    queryKey: ["backend", "checks"],
    queryFn: async () => {
      const [bookings, salons, services] = await Promise.all([
        supabase.from("bookings").select("id, start_at, status, salons(name)").eq("status", "pending").limit(500),
        supabase.from("salons").select("id, name, status, created_at, is_demo").limit(1000),
        supabase.from("services").select("salon_id").eq("is_active", true).limit(5000),
      ]);
      for (const r of [bookings, salons, services]) if (r.error) throw r.error;
      return dataIssues(bookings.data ?? [], salons.data ?? [], new Set((services.data ?? []).map((s) => s.salon_id)));
    },
  });

  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-primary">
            <Server className="size-4" aria-hidden="true" /> Backend
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">System status</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Technical health, sign-ups and data checks. Business management lives in{" "}
            <Link to="/admin" className="text-primary hover:underline">Admin</Link>.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => { void health.refetch(); void users.refetch(); void checks.refetch(); }}>
          <RefreshCw /> Refresh
        </Button>
      </div>

      <div className="mt-8">
        <LiveControls />
      </div>

      <section className="mt-8" aria-labelledby="health">
        <h2 id="health" className="mb-3 flex items-center gap-2 font-semibold"><Activity className="size-4 text-primary" /> Health</h2>
        {health.isLoading ? (
          <ListSkeleton rows={1} />
        ) : health.isError ? (
          <ErrorState error={health.error} onRetry={() => health.refetch()} />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile ok={health.data!.database.ok} label="Database" value={health.data!.database.ok ? `${health.data!.database.latencyMs} ms` : "Not reachable"} icon={Database} />
            <Tile ok label="Server round trip" value={`${health.data!.roundTripMs} ms`} icon={Server} />
            <Tile ok label="Server runtime" value={health.data!.runtime} icon={Settings2} />
            <Tile ok label="Server time (IST)" value={new Intl.DateTimeFormat("en-IN", { timeStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(health.data!.serverTime))} icon={Activity} />
          </div>
        )}
      </section>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-4 lg:col-span-2" aria-labelledby="signups">
          <h2 id="signups" className="flex items-center gap-2 font-semibold"><UserPlus className="size-4 text-primary" /> Sign-ups, last 30 days</h2>
          {users.isLoading ? (
            <ListSkeleton rows={2} />
          ) : users.isError ? (
            <ErrorState error={users.error} onRetry={() => users.refetch()} />
          ) : (
            (() => {
              const s = signupSeries(users.data ?? []);
              const series = s.series.map((p) => ({
                ...p,
                day: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${p.date}T00:00:00Z`)),
              }));
              return (
                <>
                  <p className="mb-4 text-xs text-muted-foreground">
                    {s.last30} new in 30 days · all time: {s.emailTotal} by email or Google, {s.phoneTotal} by mobile OTP
                  </p>
                  <ChartContainer config={signupChart} className="h-52 w-full">
                    <BarChart data={series} margin={{ left: 0, right: 8 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="day" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                      <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="email" stackId="a" fill="var(--color-email)" />
                      <Bar dataKey="phone" stackId="a" fill="var(--color-phone)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </>
              );
            })()
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="config">
          <h2 id="config" className="mb-3 flex items-center gap-2 font-semibold"><Settings2 className="size-4 text-primary" /> Configuration</h2>
          <ul className="space-y-2 text-sm">
            <Flag ok={health.data?.config.supabaseUrl ?? false} label="Backend connected" />
            <Flag ok={health.data?.config.serviceRoleKey ?? false} label="Server key for mobile OTP sign-in" />
            <Flag ok={firebasePhoneEnabled} label="Mobile OTP (Firebase) web settings" />
            <Flag ok={false} neutral label="Online payments: not built yet" />
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">Only yes/no is shown here. Keys and secrets are never sent to the browser.</p>
        </section>
      </div>

      <section className="mt-8" aria-labelledby="checks">
        <h2 id="checks" className="mb-3 flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-primary" /> Data checks</h2>
        {checks.isLoading ? (
          <ListSkeleton rows={2} />
        ) : checks.isError ? (
          <ErrorState error={checks.error} onRetry={() => checks.refetch()} />
        ) : checks.data!.length === 0 ? (
          <p className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm"><CheckCircle2 className="size-4 text-primary" /> Nothing needs attention.</p>
        ) : (
          <ul className="space-y-2">
            {checks.data!.map((i) => (
              <li key={i.key} className={`rounded-xl border p-4 text-sm ${i.level === "warning" ? "border-warning/50 bg-warning/10" : "border-border bg-card"}`}>
                <p className="flex items-center gap-2 font-semibold">
                  {i.level === "warning" ? <AlertTriangle className="size-4" /> : <Info className="size-4" />} {i.title}
                </p>
                <p className="mt-1 text-muted-foreground">{i.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Tile({ ok, label, value, icon: Icon }: { ok: boolean; label: string; value: string; icon: typeof Server }) {
  return (
    <div className={`rounded-xl border p-4 ${ok ? "border-border bg-card" : "border-destructive/50 bg-destructive/10"}`}>
      <Icon className="size-4 text-primary" aria-hidden="true" />
      <p className="mt-2 truncate font-display text-xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Flag({ ok, label, neutral }: { ok: boolean; label: string; neutral?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <CheckCircle2 className="size-4 shrink-0 text-primary" aria-label="On" />
      ) : neutral ? (
        <Info className="size-4 shrink-0 text-muted-foreground" aria-label="Info" />
      ) : (
        <XCircle className="size-4 shrink-0 text-destructive" aria-label="Off" />
      )}
      {label}
    </li>
  );
}
