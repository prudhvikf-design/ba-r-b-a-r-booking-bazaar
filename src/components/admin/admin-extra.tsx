import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, FileText, KeyRound, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useCommissionRate } from "@/lib/use-commission";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { addDaysToDateString, formatDateTime, formatINR, istDateString } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { adminPasswordResetLink } from "@/lib/admin-manage.functions";

/* ------------------------------------------------------------------ approvals */

export function AdminApprovals() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin", "approvals"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_approval_queue");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const decide = useMutation({
    mutationFn: async ({ salonId, approve }: { salonId: string; approve: boolean }) => {
      const note = notes[salonId]?.trim();
      const { error } = await supabase.rpc("admin_review_salon", {
        _salon_id: salonId,
        _approve: approve,
        ...(note ? { _notes: note } : {}),
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.approve ? "Salon approved and live" : "Salon rejected");
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const openDoc = async (path: string) => {
    const { data, error } = await supabase.storage.from("salon-documents").createSignedUrl(path, 600);
    if (error) toast.error(errorMessage(error));
    else window.open(data.signedUrl, "_blank", "noopener");
  };

  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length)
    return <EmptyState title="No registration requests" description="New salon registrations appear here." />;

  return (
    <ul className="space-y-3">
      {q.data.map((r) => {
        const docs = Array.isArray(r.documents) ? (r.documents as string[]) : [];
        return (
          <li key={r.request_id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{r.salon_name}</p>
              <Badge
                variant={r.decision === "pending" ? "warning" : r.decision === "approved" ? "success" : "danger"}
              >
                {r.decision}
              </Badge>
              <Badge variant="muted">salon {r.salon_status}</Badge>
              <Link
                to="/salons/$slug"
                params={{ slug: r.salon_slug }}
                className="ml-auto text-sm text-primary hover:underline"
              >
                View listing
              </Link>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {r.address}, {r.city} · {r.salon_phone ?? "no phone"} · {r.services} services ·{" "}
              {r.staff} staff
            </p>
            <p className="text-sm">
              Owner: {r.owner_name || "—"} {r.owner_phone ? `· ${r.owner_phone}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">Submitted {formatDateTime(r.submitted_at)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {docs.length ? (
                docs.map((p, i) => (
                  <Button key={p} variant="outline" size="sm" onClick={() => void openDoc(p)}>
                    <FileText /> Document {i + 1}
                  </Button>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">No documents uploaded yet</span>
              )}
            </div>
            {r.reviewer_notes && <p className="mt-2 text-sm">Note: {r.reviewer_notes}</p>}
            <div className="mt-3 space-y-2">
              <Textarea
                placeholder="Note to the owner (optional), e.g. what's missing"
                maxLength={1000}
                value={notes[r.salon_id] ?? ""}
                onChange={(e) => setNotes((n) => ({ ...n, [r.salon_id]: e.target.value }))}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="hero"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ salonId: r.salon_id, approve: true })}
                >
                  <Check /> {r.salon_status === "active" ? "Keep authorised" : "Approve & authorise"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ salonId: r.salon_id, approve: false })}
                >
                  <X /> {r.salon_status === "active" ? "Unauthorise" : "Reject"}
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ activity */

export function AdminActivity() {
  const to = istDateString();
  const from = addDaysToDateString(to, -29);
  const q = useQuery({
    queryKey: ["admin", "activity", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_activity", { _from: from, _to: to });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const rows = [...(q.data ?? [])].reverse();
  const sum = (k: "registrations" | "logins" | "salon_views" | "searches") =>
    rows.reduce((s, r) => s + Number(r[k]), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["New customers", sum("registrations")],
            ["Logins", sum("logins")],
            ["Salon visits", sum("salon_views")],
            ["Searches", sum("searches")],
          ] as const
        ).map(([label, n]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4">
            <p className="font-display text-2xl font-black tracking-tight">{n}</p>
            <p className="text-xs text-muted-foreground">{label} · last 30 days</p>
          </div>
        ))}
      </div>
      <div className="max-h-96 overflow-auto rounded-xl border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Registrations</TableHead>
              <TableHead className="text-right">Logins</TableHead>
              <TableHead className="text-right">Salon visits</TableHead>
              <TableHead className="text-right">Searches</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.day}>
                <TableCell>{r.day}</TableCell>
                <TableCell className="text-right">{r.registrations}</TableCell>
                <TableCell className="text-right">{r.logins}</TableCell>
                <TableCell className="text-right">{r.salon_views}</TableCell>
                <TableCell className="text-right">{r.searches}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ daily reports */

export function AdminDailyReports() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin", "daily-reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_reports")
        .select("*, most_visited:salons!daily_reports_most_visited_salon_id_fkey(name), top_booked:salons!daily_reports_highest_booking_salon_id_fkey(name), popular:services(name)")
        .order("report_date", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data ?? [];
    },
  });
  const run = useMutation({
    mutationFn: async (day: string) => {
      const { error } = await supabase.rpc("admin_generate_daily_report", { _day: day });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Report generated");
      qc.invalidateQueries({ queryKey: ["admin", "daily-reports"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const today = istDateString();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-muted-foreground">
          A report is created automatically every night at 12:15 am for the previous day.
        </p>
        <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate(today)}>
          <RefreshCw /> Generate today so far
        </Button>
      </div>
      {q.isLoading ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState title="No reports yet" description="The first one appears after tonight's run." />
      ) : (
        <div className="overflow-auto rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Customers</TableHead>
                <TableHead className="text-right">Logins</TableHead>
                <TableHead className="text-right">Visits</TableHead>
                <TableHead className="text-right">Bookings</TableHead>
                <TableHead className="text-right">Completed</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead>Most visited</TableHead>
                <TableHead>Most booked</TableHead>
                <TableHead>Top service</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.report_date}</TableCell>
                  <TableCell className="text-right">{r.total_customers}</TableCell>
                  <TableCell className="text-right">{r.total_logins}</TableCell>
                  <TableCell className="text-right">{r.total_salon_visits}</TableCell>
                  <TableCell className="text-right">{r.total_bookings}</TableCell>
                  <TableCell className="text-right">{r.completed_services}</TableCell>
                  <TableCell className="text-right">{formatINR(Number(r.revenue_paise))}</TableCell>
                  <TableCell>{r.most_visited?.name ?? "—"}</TableCell>
                  <TableCell>{r.top_booked?.name ?? "—"}</TableCell>
                  <TableCell>{r.popular?.name ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ audit log */

export function AdminAuditLog() {
  const q = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id, action, entity_type, entity_id, metadata, created_at, profiles(full_name)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState title="No changes recorded yet" />;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
      {q.data.map((l) => (
        <li key={l.id} className="px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="muted">{l.entity_type}</Badge>
            <span className="font-medium">{l.action}</span>
            <span className="text-muted-foreground">by {l.profiles?.full_name || "system"}</span>
            <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
          </div>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
            {JSON.stringify(l.metadata)}
          </p>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ password reset */

/** Creates a one-time reset link the admin can send to the user by WhatsApp or SMS. */
export function ResetLinkButton({ userId, name }: { userId: string; name: string }) {
  const [link, setLink] = useState<string | null>(null);
  const make = useMutation({
    mutationFn: () =>
      adminPasswordResetLink({ data: { userId, origin: window.location.origin } }),
    onSuccess: (r) => setLink(r.link),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied. Send it to " + name);
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={make.isPending} onClick={() => make.mutate()}>
        <KeyRound /> {make.isPending ? "Creating…" : "Password reset link"}
      </Button>
      {link && (
        <>
          <Button size="sm" variant="hero" onClick={() => void copy()}>
            Copy link
          </Button>
          <a
            className="text-sm text-primary underline"
            href={`https://wa.me/?text=${encodeURIComponent(`BaRbaR: set a new password here (one-time link): ${link}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Send on WhatsApp
          </a>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ commission setting */

export function CommissionSetting() {
  const qc = useQueryClient();
  const current = useCommissionRate();
  const [value, setValue] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      const pct = Number(value);
      if (!Number.isFinite(pct) || pct < 0 || pct > 50) throw new Error("Enter a % between 0 and 50");
      const { error } = await supabase
        .from("platform_settings")
        .upsert({ key: "commission_percent", value: Math.round(pct * 10) / 10, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Commission updated");
      setValue(null);
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="flex items-center gap-2">
      <Input
        className="w-24"
        inputMode="decimal"
        aria-label="Commission percent"
        value={value ?? String(Math.round(current.rate * 1000) / 10)}
        onChange={(e) => setValue(e.target.value)}
      />
      <span className="text-sm">%</span>
      <Button size="sm" variant="outline" disabled={value === null || save.isPending} onClick={() => save.mutate()}>
        Save
      </Button>
    </div>
  );
}
