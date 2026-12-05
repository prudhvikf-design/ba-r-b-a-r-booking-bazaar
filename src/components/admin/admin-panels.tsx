import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, IndianRupee, Scissors, Store, Users, Clock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DemoBadge, SalonStatusBadge } from "@/components/status-badge";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { ManageBookings, type ManagedBooking } from "@/components/booking/manage-bookings";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatDuration, formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import type { AppRole, SalonStatus } from "@/lib/types";
import { displayContact } from "@/lib/otp";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { salonInsights } from "@/lib/salon-insights";

type Overview = {
  customers: number; salons: number; salons_pending: number; services: number; staff: number;
  bookings: number; bookings_upcoming: number; bookings_completed: number; bookings_cancelled: number; booked_value_paise: number;
};

export function AdminOverview() {
  const q = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_overview");
      if (error) throw error;
      return data as unknown as Overview;
    },
  });
  if (q.isLoading) return <ListSkeleton rows={2} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data!;
  const cards = [
    { label: "Users", value: o.customers, icon: Users },
    { label: "Salons", value: o.salons, icon: Store },
    { label: "Awaiting approval", value: o.salons_pending, icon: Clock, highlight: o.salons_pending > 0 },
    { label: "Services", value: o.services, icon: Scissors },
    { label: "Total bookings", value: o.bookings, icon: CalendarDays },
    { label: "Upcoming bookings", value: o.bookings_upcoming, icon: CalendarDays },
    { label: "Completed", value: o.bookings_completed, icon: CalendarDays },
    { label: "Booked value", value: formatINR(o.booked_value_paise), icon: IndianRupee },
  ];
  return (
    <div className="space-y-8">
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className={`rounded-xl border p-4 ${c.highlight ? "border-warning/50 bg-warning/10" : "border-border bg-card"}`}>
          <c.icon className="size-4 text-primary" aria-hidden="true" />
          <p className="mt-2 font-display text-2xl font-bold">{c.value}</p>
          <p className="text-xs text-muted-foreground">{c.label}</p>
        </div>
      ))}
    </div>
    <AdminTrends />
    </div>
  );
}

const adminBookingsQuery = {
  queryKey: ["admin", "bookings"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("bookings")
      .select("id, start_at, end_at, status, service_name, price_paise, notes, staff(name), profiles(full_name, phone), salons(name)")
      .order("start_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return (data ?? []) as ManagedBooking[];
  },
};

/** Platform-wide trends from the latest 500 bookings. */
function AdminTrends() {
  const q = useQuery(adminBookingsQuery);
  if (q.isLoading) return <ListSkeleton rows={2} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data ?? [];
  if (!rows.length) return null;
  const s = salonInsights(rows);
  const series = s.daily.map((d) => ({
    day: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d.date}T00:00:00Z`)),
    bookings: d.bookings,
  }));
  const bySalon = new Map<string, number>();
  for (const b of rows) if (b.status !== "cancelled" && b.salons?.name) bySalon.set(b.salons.name, (bySalon.get(b.salons.name) ?? 0) + 1);
  const topSalons = [...bySalon.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="rounded-xl border border-border bg-card p-4 lg:col-span-2" aria-labelledby="admin-trend">
        <h3 id="admin-trend" className="font-semibold">Bookings, last 30 days</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Excludes cancellations · no-show rate {Math.round(s.noShowRate * 100)}% · cancellation rate {Math.round(s.cancelRate * 100)}%
        </p>
        <ChartContainer config={{ bookings: { label: "Bookings", color: "var(--primary)" } } satisfies ChartConfig} className="h-52 w-full">
          <BarChart data={series} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="bookings" fill="var(--color-bookings)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </section>
      <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="admin-top-salons">
        <h3 id="admin-top-salons" className="mb-3 font-semibold">Most booked salons</h3>
        <ol className="space-y-2 text-sm">
          {topSalons.map(([name, count], i) => (
            <li key={name} className="flex justify-between gap-3">
              <span className="truncate"><span className="mr-2 text-muted-foreground">{i + 1}.</span>{name}</span>
              <span className="shrink-0 text-muted-foreground">{count}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-muted-foreground">Top services: {s.topServices.slice(0, 3).map((x) => x.name).join(", ") || "none completed yet"}</p>
      </section>
    </div>
  );
}

const ROLE_LABEL: Record<AppRole, string> = { customer: "Customer", salon_owner: "Salon owner", admin: "Admin" };

export function AdminUsers() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState<{ id: string; name: string; role: AppRole; grant: boolean } | null>(null);
  const q = useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_users");
      if (error) throw error;
      return data ?? [];
    },
  });
  const m = useMutation({
    mutationFn: async (p: { id: string; role: AppRole; grant: boolean }) => {
      const { error } = await supabase.rpc("admin_set_role", { _user_id: p.id, _role: p.role, _grant: p.grant });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Role updated"); qc.invalidateQueries({ queryKey: ["admin"] }); setPending(null); },
    onError: (e) => { toast.error(errorMessage(e)); setPending(null); },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const f = filter.trim().toLowerCase();
  const rows = (q.data ?? []).filter((u) => !f || `${u.full_name} ${u.email} ${u.phone ?? ""} ${u.city ?? ""}`.toLowerCase().includes(f));
  return (
    <div>
      <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search name, email, phone or city" className="mb-4 max-w-sm" aria-label="Search users" />
      {rows.length === 0 ? <EmptyState title="No users found" /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{u.full_name || "—"} {u.id === user?.id && <span className="text-xs text-muted-foreground">(you)</span>}</p>
                <p className="truncate text-sm text-muted-foreground">{displayContact(u.email)}{u.phone && !u.email?.endsWith(".invalid") ? ` · ${u.phone}` : ""}{u.city ? ` · ${u.city}` : ""}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {u.roles.map((r) => <Badge key={r} variant={r === "admin" ? "gold" : "muted"}>{ROLE_LABEL[r]}</Badge>)}
                  <span className="text-xs text-muted-foreground">{u.booking_count} bookings · Joined {u.created_at ? new Date(u.created_at).toLocaleDateString("en-IN") : "—"}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {(["salon_owner", "admin"] as AppRole[]).map((r) => {
                  const has = u.roles.includes(r);
                  const self = u.id === user?.id && r === "admin";
                  return (
                    <Button key={r} size="sm" variant={has ? "outline" : "goldOutline"} disabled={self}
                      onClick={() => setPending({ id: u.id, name: u.full_name || displayContact(u.email), role: r, grant: !has })}>
                      {has ? `Remove ${ROLE_LABEL[r].toLowerCase()}` : `Make ${ROLE_LABEL[r].toLowerCase()}`}
                    </Button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.grant ? "Grant" : "Remove"} {pending && ROLE_LABEL[pending.role].toLowerCase()} role?</AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.grant ? "This gives" : "This removes"} {pending?.name} {pending?.role === "admin" ? "full admin access to all data." : "salon owner access."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); if (pending) m.mutate(pending); }}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function AdminSalons() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<SalonStatus | "all">("all");
  const q = useQuery({
    queryKey: ["admin", "salons"],
    queryFn: async () => {
      const { data, error } = await supabase.from("salons").select("*, profiles(full_name)").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const m = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: SalonStatus }) => {
      const { error } = await supabase.from("salons").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Salon status updated");
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["salons"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const rows = (q.data ?? []).filter((s) => filter === "all" || s.status === filter);
  return (
    <div>
      <Select value={filter} onValueChange={(v) => setFilter(v as SalonStatus | "all")}>
        <SelectTrigger className="mb-4 w-52" aria-label="Filter by status"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All salons</SelectItem>
          <SelectItem value="pending">Awaiting approval</SelectItem>
          <SelectItem value="active">Live</SelectItem>
          <SelectItem value="suspended">Suspended</SelectItem>
        </SelectContent>
      </Select>
      {rows.length === 0 ? <EmptyState title="No salons in this view" /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to="/salons/$slug" params={{ slug: s.slug }} className="font-medium hover:text-primary">{s.name}</Link>
                  <SalonStatusBadge status={s.status} />
                  {s.is_demo && <DemoBadge />}
                </div>
                <p className="text-sm text-muted-foreground">
                  {s.area}, {s.city} · Owner: {s.profiles?.full_name || (s.owner_id ? "—" : "None (demo)")}
                </p>
              </div>
              <div className="flex gap-2">
                {s.status !== "active" && <Button size="sm" variant="hero" disabled={m.isPending} onClick={() => m.mutate({ id: s.id, status: "active" })}>Approve</Button>}
                {s.status !== "suspended" && <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: s.id, status: "suspended" })}>Suspend</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminServices() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["admin", "services"],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*, salons(name, is_demo)").order("salon_id").order("sort_order").limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const m = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("services").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "services"] }); qc.invalidateQueries({ queryKey: ["salon"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const f = filter.trim().toLowerCase();
  const rows = (q.data ?? []).filter((s) => !f || `${s.name} ${s.category} ${s.salons?.name ?? ""}`.toLowerCase().includes(f));
  return (
    <div>
      <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search service, category or salon" className="mb-4 max-w-sm" aria-label="Search services" />
      {rows.length === 0 ? <EmptyState title="No services found" /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.name} <span className="text-sm font-normal text-muted-foreground">· {s.salons?.name}</span></p>
                <p className="text-sm text-muted-foreground">{s.category} · {formatINR(s.price_paise)} · {formatDuration(s.duration_min)}</p>
              </div>
              <Switch checked={s.is_active} onCheckedChange={(v) => m.mutate({ id: s.id, is_active: v })} aria-label={`${s.is_active ? "Hide" : "Show"} ${s.name}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


export function AdminStaff() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["admin", "staff"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff")
        .select("id, name, title, years_experience, is_active, salon_id, salons(name, city, area)")
        .order("name")
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const m = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("staff").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Barber status updated");
      qc.invalidateQueries({ queryKey: ["admin", "staff"] });
      qc.invalidateQueries({ queryKey: ["salon"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const f = filter.trim().toLowerCase();
  const rows = (q.data ?? []).filter((s) =>
    !f || `${s.name} ${s.title ?? ""} ${s.salons?.name ?? ""} ${s.salons?.city ?? ""} ${s.salons?.area ?? ""}`.toLowerCase().includes(f)
  );
  return (
    <div>
      <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search barber, salon or city" className="mb-4 max-w-sm" aria-label="Search barbers" />
      {rows.length === 0 ? <EmptyState title="No barbers found" /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-muted-foreground">
                  {s.title || "Barber"} · {s.salons?.name || "Unknown salon"}
                  {s.salons?.area || s.salons?.city ? ` · ${[s.salons?.area, s.salons?.city].filter(Boolean).join(", ")}` : ""}
                </p>
                {s.years_experience !== null && <p className="text-xs text-muted-foreground">{s.years_experience} years experience</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={s.is_active ? "success" : "muted"}>{s.is_active ? "Active" : "Hidden"}</Badge>
                <Switch checked={s.is_active} disabled={m.isPending} onCheckedChange={(v) => m.mutate({ id: s.id, is_active: v })} aria-label={`${s.is_active ? "Hide" : "Activate"} ${s.name}`} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminBookings() {
  const q = useQuery(adminBookingsQuery);
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <ManageBookings rows={q.data ?? []} showSalon />;
}

const adminUsersQuery = {
  queryKey: ["admin", "users"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_list_users");
    if (error) throw error;
    return data ?? [];
  },
};

const adminSalonsQuery = {
  queryKey: ["admin", "salons", "with-services"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("salons")
      .select("*, services(id, is_active), staff(id)")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data ?? [];
  },
};

/** Salons waiting for approval, with everything needed to decide: owner contact, address, setup progress. */
export function AdminApprovals() {
  const qc = useQueryClient();
  const salons = useQuery(adminSalonsQuery);
  const users = useQuery(adminUsersQuery);
  const m = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: SalonStatus }) => {
      const { error } = await supabase.from("salons").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.status === "active" ? "Salon approved and now live" : "Salon rejected");
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["salons"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (salons.isLoading || users.isLoading) return <ListSkeleton />;
  if (salons.isError) return <ErrorState error={salons.error} onRetry={() => salons.refetch()} />;
  if (users.isError) return <ErrorState error={users.error} onRetry={() => users.refetch()} />;
  const owners = new Map((users.data ?? []).map((u) => [u.id, u]));
  const pending = (salons.data ?? []).filter((s) => s.status === "pending");
  if (!pending.length) return <EmptyState title="No salons waiting for approval" description="New salon registrations will appear here." />;
  return (
    <ul className="space-y-3">
      {pending.map((s) => {
        const o = s.owner_id ? owners.get(s.owner_id) : undefined;
        const activeServices = s.services.filter((x) => x.is_active).length;
        return (
          <li key={s.id} className="rounded-xl border border-warning/40 bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-muted-foreground">
                  {s.address_line}, {s.area}, {s.city}{s.pincode ? ` ${s.pincode}` : ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Registered {formatDateTime(s.created_at)} · {activeServices} active service{activeServices === 1 ? "" : "s"} · {s.staff.length} team member{s.staff.length === 1 ? "" : "s"}
                  {s.phone ? ` · Salon phone ${s.phone}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="hero" disabled={m.isPending} onClick={() => m.mutate({ id: s.id, status: "active" })}>Approve</Button>
                <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: s.id, status: "suspended" })}>Reject</Button>
              </div>
            </div>
            <div className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">
              <span className="font-medium">Owner:</span> {o?.full_name || "Unknown"} · {displayContact(o?.email)}
              {o?.phone && !o.email?.endsWith(".invalid") ? ` · ${o.phone}` : ""}
              {o?.created_at ? ` · joined ${formatDateTime(o.created_at)}` : ""}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Every salon owner with contact details and their salons. */
export function AdminOwners() {
  const salons = useQuery(adminSalonsQuery);
  const users = useQuery(adminUsersQuery);
  const [filter, setFilter] = useState("");
  if (salons.isLoading || users.isLoading) return <ListSkeleton />;
  if (salons.isError) return <ErrorState error={salons.error} onRetry={() => salons.refetch()} />;
  if (users.isError) return <ErrorState error={users.error} onRetry={() => users.refetch()} />;
  const byOwner = new Map<string, NonNullable<typeof salons.data>>();
  for (const s of salons.data ?? []) if (s.owner_id) byOwner.set(s.owner_id, [...(byOwner.get(s.owner_id) ?? []), s]);
  const f = filter.trim().toLowerCase();
  const owners = (users.data ?? [])
    .filter((u) => u.roles.includes("salon_owner") || byOwner.has(u.id))
    .filter((u) => !f || `${u.full_name} ${u.email} ${u.phone ?? ""} ${(byOwner.get(u.id) ?? []).map((s) => `${s.name} ${s.city}`).join(" ")}`.toLowerCase().includes(f));
  return (
    <div>
      <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search owner, salon or city" className="mb-4 max-w-sm" aria-label="Search salon owners" />
      {owners.length === 0 ? <EmptyState title="No salon owners found" /> : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {owners.map((u) => (
            <li key={u.id} className="p-4">
              <p className="font-medium">{u.full_name || "Unnamed owner"}</p>
              <p className="text-sm text-muted-foreground">
                {displayContact(u.email)}{u.phone && !u.email?.endsWith(".invalid") ? ` · ${u.phone}` : ""}{u.city ? ` · ${u.city}` : ""} · joined {formatDateTime(u.created_at)}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {(byOwner.get(u.id) ?? []).map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-sm">
                    {s.name}, {s.city} <SalonStatusBadge status={s.status} />
                  </li>
                ))}
                {!byOwner.has(u.id) && <li className="text-sm text-muted-foreground">No salon registered yet</li>}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
