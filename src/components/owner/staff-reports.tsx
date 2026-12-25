import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Download, IndianRupee, Scissors, UserCheck, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { formatINR, istDateString } from "@/lib/format";
import {
  buildStaffReport,
  rangeForPeriod,
  rangeToUtcBounds,
  rollupDays,
  staffReportCsv,
  type Granularity,
  type DateRange,
  type ReportBooking,
  type ReportPeriod,
  type StaffLine,
} from "@/lib/staff-report";

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "custom", label: "Custom dates" },
];

/** Employee-wise performance, services and revenue for one salon. */
export function StaffReports({ salonId }: { salonId: string }) {
  const today = istDateString();
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [custom, setCustom] = useState<DateRange>({ from: today, to: today });
  const [staffFilter, setStaffFilter] = useState<string>("all");
  const [granularity, setGranularity] = useState<Granularity>("day");
  const range = rangeForPeriod(period, custom, today);
  const { startIso, endIso } = rangeToUtcBounds(range);

  const staff = useQuery({
    queryKey: ["owner", "report-staff", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff")
        .select("id, name, staff_code")
        .eq("salon_id", salonId)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const bookings = useQuery({
    queryKey: ["owner", "report-bookings", salonId, startIso, endIso],
    queryFn: async (): Promise<ReportBooking[]> => {
      const { data, error } = await supabase
        .from("bookings")
        .select("start_at, status, price_paise, service_name, staff_id, customer_id")
        .eq("salon_id", salonId)
        .gte("start_at", startIso)
        .lt("start_at", endIso)
        .limit(5000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const feedback = useQuery({
    queryKey: ["owner", "report-feedback", salonId, startIso, endIso],
    queryFn: async () => {
      const [tips, reviews] = await Promise.all([
        supabase
          .from("tips")
          .select("staff_id, amount_paise, created_at")
          .eq("salon_id", salonId)
          .gte("created_at", startIso)
          .lt("created_at", endIso),
        supabase
          .from("reviews")
          .select("staff_id, rating, rating_scale, created_at")
          .eq("salon_id", salonId)
          .gte("created_at", startIso)
          .lt("created_at", endIso),
      ]);
      if (tips.error) throw tips.error;
      if (reviews.error) throw reviews.error;
      return { tips: tips.data ?? [], reviews: reviews.data ?? [] };
    },
  });

  const report = useMemo(
    () =>
      bookings.data && staff.data
        ? buildStaffReport(bookings.data, staff.data, range, new Date(), feedback.data ?? {})
        : null,
    // range is derived from these values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings.data, staff.data, feedback.data, range.from, range.to],
  );

  const download = () => {
    if (!report) return;
    const blob = new Blob([staffReportCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `barbar-staff-report-${range.from}-to-${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const codes = new Map((staff.data ?? []).map((s) => [s.id, s.staff_code ?? ""]));
  const shown: StaffLine[] =
    report?.staff.filter((l) => staffFilter === "all" || l.staffId === staffFilter) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="report-period">Period</Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as ReportPeriod)}>
            <SelectTrigger id="report-period" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {period === "custom" && (
          <>
            <div className="space-y-1">
              <Label htmlFor="report-from">From</Label>
              <Input
                id="report-from"
                type="date"
                max={today}
                value={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="report-to">To</Label>
              <Input
                id="report-to"
                type="date"
                max={today}
                value={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              />
            </div>
          </>
        )}
        <div className="space-y-1">
          <Label htmlFor="report-staff">Employee</Label>
          <Select value={staffFilter} onValueChange={setStaffFilter}>
            <SelectTrigger id="report-staff" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All employees</SelectItem>
              {(staff.data ?? []).map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" onClick={download} disabled={!report?.staff.length}>
          <Download /> Download CSV
        </Button>
      </div>

      {bookings.isLoading || staff.isLoading ? (
        <ListSkeleton />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
      ) : staff.isError ? (
        <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
      ) : !report || !report.staff.length ? (
        <EmptyState
          title="No team or bookings yet"
          description="Add team members and take bookings to see performance reports."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile icon={Scissors} label="Services completed" value={String(report.totals.completed)} />
            <Tile icon={UserCheck} label="Customers served" value={String(report.totals.customers)} />
            <Tile icon={IndianRupee} label="Revenue" value={formatINR(report.totals.revenuePaise)} />
            <Tile
              icon={XCircle}
              label="Cancelled / no-show"
              value={`${report.totals.cancelled} / ${report.totals.noShow}`}
            />
            <Tile icon={Award} label="Tips" value={formatINR(report.totals.tipsPaise)} />
          </div>

          {(report.topByServices || report.topByRevenue) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {report.topByServices && (
                <Highlight
                  title="Most services"
                  name={report.topByServices.name}
                  detail={`${report.topByServices.completed} services completed`}
                />
              )}
              {report.topByRevenue && (
                <Highlight
                  title="Highest revenue"
                  name={report.topByRevenue.name}
                  detail={formatINR(report.topByRevenue.revenuePaise)}
                />
              )}
            </div>
          )}

          <section>
            <h3 className="mb-2 font-display text-lg font-semibold">Employee performance</h3>
            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead className="text-right">Services</TableHead>
                    <TableHead className="text-right">Customers</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                    <TableHead className="text-right">No-show</TableHead>
                    <TableHead className="text-right">Upcoming</TableHead>
                    <TableHead className="text-right">Tips</TableHead>
                    <TableHead className="text-right">Rating</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((l) => (
                    <TableRow key={l.staffId}>
                      <TableCell>
                        <p className="font-medium">{l.name}</p>
                        <p className="text-xs text-muted-foreground">
                          ID {codes.get(l.staffId) || l.staffId.slice(0, 8).toUpperCase()}
                        </p>
                      </TableCell>
                      <TableCell className="text-right">{l.completed}</TableCell>
                      <TableCell className="text-right">{l.customers}</TableCell>
                      <TableCell className="text-right">{formatINR(l.revenuePaise)}</TableCell>
                      <TableCell className="text-right">{l.cancelled}</TableCell>
                      <TableCell className="text-right">{l.noShow}</TableCell>
                      <TableCell className="text-right">{l.upcoming}</TableCell>
                      <TableCell className="text-right">{formatINR(l.tipsPaise)}</TableCell>
                      <TableCell className="text-right">
                        {l.rating != null ? `${l.rating} (${l.reviews})` : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section>
            <h3 className="mb-2 font-display text-lg font-semibold">Services by employee</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {shown.map((l) => (
                <div key={l.staffId} className="rounded-xl border border-border bg-card p-4">
                  <p className="font-medium">{l.name}</p>
                  {l.services.length ? (
                    <ul className="mt-2 space-y-1 text-sm">
                      {l.services.map((s) => (
                        <li key={s.service} className="flex justify-between gap-2">
                          <span>
                            {s.service} × {s.count}
                          </span>
                          <span className="text-muted-foreground">
                            {formatINR(s.revenuePaise)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      No completed services in this period.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 font-display text-lg font-semibold">Service-wise revenue</h3>
              <LineTable
                rows={report.services.map((s) => ({
                  key: s.service,
                  label: s.service,
                  count: s.count,
                  revenuePaise: s.revenuePaise,
                }))}
              />
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold">Income</h3>
                <Select value={granularity} onValueChange={(v) => setGranularity(v as Granularity)}>
                  <SelectTrigger className="w-32" aria-label="Group income by">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Daily</SelectItem>
                    <SelectItem value="week">Weekly</SelectItem>
                    <SelectItem value="month">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <LineTable
                rows={[...rollupDays(report.days, granularity)].reverse().map((d) => ({
                  key: d.date,
                  label: granularity === "week" ? `Week of ${d.date}` : d.date,
                  count: d.completed,
                  revenuePaise: d.revenuePaise,
                }))}
              />
            </div>
          </section>
          <p className="text-xs text-muted-foreground">
            Revenue counts completed bookings at the booked price. Tips are recorded by customers
            after their visit; ratings are shown out of 5.
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ icon: Icon, label, value }: { icon: typeof Award; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Icon className="size-4 text-primary" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-black tracking-tight">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Highlight({ title, name, detail }: { title: string; name: string; detail: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <Award className="size-6 text-primary" aria-hidden="true" />
      <div>
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className="font-semibold">{name}</p>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function LineTable({
  rows,
}: {
  rows: { key: string; label: string; count: number; revenuePaise: number }[];
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <div className="max-h-80 overflow-y-auto rounded-xl border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className="text-right">Completed</TableHead>
            <TableHead className="text-right">Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.key}>
              <TableCell>{r.label}</TableCell>
              <TableCell className="text-right">{r.count}</TableCell>
              <TableCell className="text-right">{formatINR(r.revenuePaise)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
