import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronDown,
  IndianRupee,
  Scissors,
  Store,
  Users,
  Clock,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BookingStatusBadge, DemoBadge, SalonStatusBadge } from "@/components/status-badge";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { ManageBookings, type ManagedBooking } from "@/components/booking/manage-bookings";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatDuration, formatINR, formatLongDate } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import type { AppRole, SalonStatus } from "@/lib/types";
import { salonReadiness } from "@/lib/salon-readiness";
import {
  COMMISSION_PERCENT_LABEL,
  commissionBySalon,
  completedMonths,
  monthLabel,
  sumTotals,
  type CommissionBooking,
} from "@/lib/commission";

type Overview = {
  customers: number;
  salons: number;
  salons_pending: number;
  services: number;
  staff: number;
  bookings: number;
  bookings_upcoming: number;
  bookings_completed: number;
  bookings_cancelled: number;
  booked_value_paise: number;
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
    {
      label: "Awaiting approval",
      value: o.salons_pending,
      icon: Clock,
      highlight: o.salons_pending > 0,
    },
    { label: "Services", value: o.services, icon: Scissors },
    { label: "Total bookings", value: o.bookings, icon: CalendarDays },
    { label: "Upcoming bookings", value: o.bookings_upcoming, icon: CalendarDays },
    { label: "Completed", value: o.bookings_completed, icon: CalendarDays },
    { label: "Booked value", value: formatINR(o.booked_value_paise), icon: IndianRupee },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className={`rounded-xl border p-4 ${c.highlight ? "border-warning/50 bg-warning/10" : "border-border bg-card"}`}
        >
          <c.icon className="size-4 text-primary" aria-hidden="true" />
          <p className="mt-2 font-display text-2xl font-bold">{c.value}</p>
          <p className="text-xs text-muted-foreground">{c.label}</p>
        </div>
      ))}
    </div>
  );
}

const ROLE_LABEL: Record<AppRole, string> = {
  customer: "Customer",
  salon_owner: "Salon owner",
  admin: "Admin",
};

type CustomerBooking = {
  id: string;
  start_at: string;
  end_at: string;
  status: ManagedBooking["status"];
  service_name: string;
  price_paise: number;
  salon_name: string;
};

export function AdminUsers() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    id: string;
    name: string;
    role: AppRole;
    grant: boolean;
  } | null>(null);
  const q = useQuery({
    queryKey: ["admin", "customers"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_customers");
      if (error) throw error;
      return (data ?? []).map((customer) => ({
        ...customer,
        bookings: Array.isArray(customer.bookings)
          ? (customer.bookings as unknown as CustomerBooking[])
          : [],
      }));
    },
  });
  const m = useMutation({
    mutationFn: async (p: { id: string; role: AppRole; grant: boolean }) => {
      const { error } = await supabase.rpc("admin_set_role", {
        _user_id: p.id,
        _role: p.role,
        _grant: p.grant,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["admin"] });
      setPending(null);
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setPending(null);
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const f = filter.trim().toLowerCase();
  const rows = (q.data ?? []).filter(
    (customer) =>
      !f ||
      `${customer.full_name} ${customer.email ?? ""} ${customer.phone ?? ""}`
        .toLowerCase()
        .includes(f),
  );
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        Private customer records. Only verified administrators can open this list.
      </p>
      <Input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Search customer name, email or mobile"
        className="mb-4 max-w-sm"
        aria-label="Search customers"
      />
      {rows.length === 0 ? (
        <EmptyState title="No customers found" />
      ) : (
        <ul className="space-y-3">
          {rows.map((customer) => {
            const isExpanded = expanded === customer.id;
            const displayName =
              customer.full_name || customer.email || customer.phone || "Customer";
            return (
              <li key={customer.id} className="rounded-xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">
                        {displayName}{" "}
                        {customer.id === user?.id && (
                          <span className="text-xs text-muted-foreground">(you)</span>
                        )}
                      </p>
                      <Badge
                        variant={
                          customer.account_status === "active"
                            ? "success"
                            : customer.account_status === "suspended"
                              ? "danger"
                              : "muted"
                        }
                      >
                        {customer.account_status}
                      </Badge>
                    </div>
                    <p className="mt-1 break-words text-sm text-muted-foreground">
                      {customer.email || "No email saved"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {customer.phone || "No mobile saved"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Registered {formatLongDate(customer.registered_at)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {customer.roles.map((role) => (
                        <Badge key={role} variant={role === "admin" ? "gold" : "muted"}>
                          {ROLE_LABEL[role]}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={isExpanded}
                    onClick={() => setExpanded(isExpanded ? null : customer.id)}
                  >
                    {isExpanded ? "Hide" : "View"} bookings ({customer.bookings.length})
                    <ChevronDown
                      className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </Button>
                </div>
                {isExpanded && (
                  <div className="mt-4 border-t border-border pt-4">
                    {customer.bookings.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No booking history yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {customer.bookings.map((booking) => (
                          <li key={booking.id} className="rounded-lg bg-muted/50 p-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{booking.service_name}</p>
                              <BookingStatusBadge status={booking.status} />
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {booking.salon_name} · {formatDateTime(booking.start_at)}
                            </p>
                            <p className="mt-1 text-sm font-medium">
                              {formatINR(booking.price_paise)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                  {(["salon_owner", "admin"] as AppRole[]).map((role) => {
                    const has = customer.roles.includes(role);
                    const self = customer.id === user?.id && role === "admin";
                    return (
                      <Button
                        key={role}
                        size="sm"
                        variant={has ? "outline" : "goldOutline"}
                        disabled={self}
                        onClick={() =>
                          setPending({ id: customer.id, name: displayName, role, grant: !has })
                        }
                      >
                        {has
                          ? `Remove ${ROLE_LABEL[role].toLowerCase()}`
                          : `Make ${ROLE_LABEL[role].toLowerCase()}`}
                      </Button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.grant ? "Grant" : "Remove"}{" "}
              {pending && ROLE_LABEL[pending.role].toLowerCase()} role?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.grant ? "This gives" : "This removes"} {pending?.name}{" "}
              {pending?.role === "admin" ? "full admin access to all data." : "salon owner access."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (pending) m.mutate(pending);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function AdminSalons() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<SalonStatus | "all">("all");
  const [confirmIncomplete, setConfirmIncomplete] = useState<{
    id: string;
    name: string;
    missing: string[];
  } | null>(null);
  const q = useQuery({
    queryKey: ["admin", "salons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("salons")
        .select(
          "*, profiles(full_name), services(is_active), staff(is_active), salon_hours(is_closed)",
        )
        .order("created_at", { ascending: false });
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
        <SelectTrigger className="mb-4 w-52" aria-label="Filter by status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All salons</SelectItem>
          <SelectItem value="pending">Awaiting approval</SelectItem>
          <SelectItem value="active">Live</SelectItem>
          <SelectItem value="suspended">Suspended</SelectItem>
        </SelectContent>
      </Select>
      {rows.length === 0 ? (
        <EmptyState title="No salons in this view" />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => {
            const r = salonReadiness(s);
            const missing = r.items.filter((i) => !i.done).map((i) => i.label);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/salons/$slug"
                      params={{ slug: s.slug }}
                      className="font-medium hover:text-primary"
                    >
                      {s.name}
                    </Link>
                    <SalonStatusBadge status={s.status} />
                    {s.is_demo && <DemoBadge />}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {s.area}, {s.city} · Owner:{" "}
                    {s.profiles?.full_name || (s.owner_id ? "—" : "None (demo)")}
                  </p>
                  {!s.is_demo && (
                    <p
                      className={`mt-1 text-sm ${r.ready ? "text-success" : "text-muted-foreground"}`}
                    >
                      {r.ready
                        ? "Profile complete"
                        : `${r.done}/${r.total} complete · Missing: ${missing.join(", ")}`}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {s.status !== "active" && (
                    <Button
                      size="sm"
                      variant="hero"
                      disabled={m.isPending}
                      onClick={() =>
                        r.ready || s.is_demo
                          ? m.mutate({ id: s.id, status: "active" })
                          : setConfirmIncomplete({ id: s.id, name: s.name, missing })
                      }
                    >
                      Approve
                    </Button>
                  )}
                  {s.status !== "suspended" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={m.isPending}
                      onClick={() => m.mutate({ id: s.id, status: "suspended" })}
                    >
                      Suspend
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AlertDialog
        open={!!confirmIncomplete}
        onOpenChange={(o) => !o && setConfirmIncomplete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve an incomplete salon?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmIncomplete?.name} is still missing: {confirmIncomplete?.missing.join(", ")}.
              Customers will see it as it is.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Wait</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmIncomplete) m.mutate({ id: confirmIncomplete.id, status: "active" });
                setConfirmIncomplete(null);
              }}
            >
              Approve anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function AdminServices() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["admin", "services"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select("*, salons(name, is_demo)")
        .order("salon_id")
        .order("sort_order")
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const m = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("services").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "services"] });
      qc.invalidateQueries({ queryKey: ["salon"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const f = filter.trim().toLowerCase();
  const rows = (q.data ?? []).filter(
    (s) => !f || `${s.name} ${s.category} ${s.salons?.name ?? ""}`.toLowerCase().includes(f),
  );
  return (
    <div>
      <Input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Search service, category or salon"
        className="mb-4 max-w-sm"
        aria-label="Search services"
      />
      {rows.length === 0 ? (
        <EmptyState title="No services found" />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {s.name}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {s.salons?.name}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {s.category} · {formatINR(s.price_paise)} · {formatDuration(s.duration_min)}
                </p>
              </div>
              <Switch
                checked={s.is_active}
                onCheckedChange={(v) => m.mutate({ id: s.id, is_active: v })}
                aria-label={`${s.is_active ? "Hide" : "Show"} ${s.name}`}
              />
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
  const rows = (q.data ?? []).filter(
    (s) =>
      !f ||
      `${s.name} ${s.title ?? ""} ${s.salons?.name ?? ""} ${s.salons?.city ?? ""} ${s.salons?.area ?? ""}`
        .toLowerCase()
        .includes(f),
  );
  return (
    <div>
      <Input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Search barber, salon or city"
        className="mb-4 max-w-sm"
        aria-label="Search barbers"
      />
      {rows.length === 0 ? (
        <EmptyState title="No barbers found" />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-muted-foreground">
                  {s.title || "Barber"} · {s.salons?.name || "Unknown salon"}
                  {s.salons?.area || s.salons?.city
                    ? ` · ${[s.salons?.area, s.salons?.city].filter(Boolean).join(", ")}`
                    : ""}
                </p>
                {s.years_experience !== null && (
                  <p className="text-xs text-muted-foreground">
                    {s.years_experience} years experience
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={s.is_active ? "success" : "muted"}>
                  {s.is_active ? "Active" : "Hidden"}
                </Badge>
                <Switch
                  checked={s.is_active}
                  disabled={m.isPending}
                  onCheckedChange={(v) => m.mutate({ id: s.id, is_active: v })}
                  aria-label={`${s.is_active ? "Hide" : "Activate"} ${s.name}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminBookings() {
  const q = useQuery({
    queryKey: ["admin", "bookings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select(
          "id, start_at, end_at, status, service_name, price_paise, notes, staff(name), profiles(full_name, phone), salons(name)",
        )
        .order("start_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as ManagedBooking[];
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <ManageBookings rows={q.data ?? []} showSalon />;
}

/** Supabase returns at most 1000 rows per request, so read completed bookings page by page. */
async function fetchCompletedBookings(salonId?: string): Promise<CommissionBooking[]> {
  const page = 1000;
  const all: CommissionBooking[] = [];
  for (let from = 0; ; from += page) {
    let query = supabase
      .from("bookings")
      .select("salon_id, price_paise, status, start_at")
      .eq("status", "completed")
      .order("start_at", { ascending: false })
      .range(from, from + page - 1);
    if (salonId) query = query.eq("salon_id", salonId);
    const { data, error } = await query;
    if (error) throw error;
    all.push(...((data ?? []) as CommissionBooking[]));
    if (!data || data.length < page) return all;
  }
}

function joinedDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export function AdminCommission() {
  const [month, setMonth] = useState<string>("all");
  const q = useQuery({
    queryKey: ["admin", "commission"],
    queryFn: async () => {
      const [salons, bookings] = await Promise.all([
        supabase
          .from("salons")
          .select("id, name, city, status, is_demo, created_at, profiles(full_name)")
          .order("created_at", { ascending: false }),
        fetchCompletedBookings(),
      ]);
      if (salons.error) throw salons.error;
      return { salons: salons.data ?? [], bookings };
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const { salons, bookings } = q.data!;
  const months = completedMonths(bookings);
  const by = commissionBySalon(bookings, month === "all" ? null : month);
  const total = sumTotals(by.values());
  const period = month === "all" ? "All time" : monthLabel(month);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {COMMISSION_PERCENT_LABEL} of every completed booking, same for every salon.
        </p>
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-40" aria-label="Period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All time</SelectItem>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Salons enrolled", value: String(salons.length), icon: Store },
          {
            label: `Completed bookings · ${period}`,
            value: String(total.bookings),
            icon: CalendarDays,
          },
          {
            label: `Salon revenue · ${period}`,
            value: formatINR(total.revenuePaise),
            icon: IndianRupee,
          },
          {
            label: `Commission earned · ${period}`,
            value: formatINR(total.commissionPaise),
            icon: IndianRupee,
          },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-card p-4">
            <c.icon className="size-4 text-primary" aria-hidden="true" />
            <p className="mt-2 font-display text-2xl font-bold">{c.value}</p>
            <p className="text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
      {salons.length === 0 ? (
        <EmptyState title="No salons yet" description="Salons appear here once they enrol." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {salons.map((s) => {
            const t = by.get(s.id) ?? { bookings: 0, revenuePaise: 0, commissionPaise: 0 };
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {s.name}
                    <SalonStatusBadge status={s.status as SalonStatus} />
                    {s.is_demo && <DemoBadge />}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.city} · Owner {s.profiles?.full_name ?? "—"} · Joined{" "}
                    {joinedDate(s.created_at)}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">{formatINR(t.commissionPaise)}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.bookings} completed · {formatINR(t.revenuePaise)} revenue
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
