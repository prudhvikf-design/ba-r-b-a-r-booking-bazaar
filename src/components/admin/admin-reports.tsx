import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, CalendarDays, Download, IndianRupee, Store, Users } from "lucide-react";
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
import { ErrorState, ListSkeleton } from "@/components/states";
import { formatINR, istDateString } from "@/lib/format";
import {
  rangeForPeriod,
  rangeToUtcBounds,
  type DateRange,
  type ReportPeriod,
} from "@/lib/staff-report";
import {
  buildPlatformReport,
  platformSalonsCsv,
  type CountLine,
  type PlatformBooking,
} from "@/lib/admin-reports";

const PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "custom", label: "Custom dates" },
];

/** Supabase returns at most 1000 rows per request, so read the range page by page. */
async function fetchBookings(startIso: string, endIso: string): Promise<PlatformBooking[]> {
  const page = 1000;
  const all: PlatformBooking[] = [];
  for (let from = 0; from < 50_000; from += page) {
    const { data, error } = await supabase
      .from("bookings")
      .select("start_at, created_at, status, price_paise, service_name, salon_id, customer_id, staff_id")
      .gte("start_at", startIso)
      .lt("start_at", endIso)
      .order("start_at")
      .range(from, from + page - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < page) break;
  }
  return all;
}

/** Platform-wide salon, service and city reports for super admins. */
export function AdminReports() {
  const today = istDateString();
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [custom, setCustom] = useState<DateRange>({ from: today, to: today });
  const range = rangeForPeriod(period, custom, today);
  const { startIso, endIso } = rangeToUtcBounds(range);

  const bookings = useQuery({
    queryKey: ["admin", "report-bookings", startIso, endIso],
    queryFn: () => fetchBookings(startIso, endIso),
  });
  const catalog = useQuery({
    queryKey: ["admin", "report-catalog"],
    queryFn: async () => {
      const [salons, services] = await Promise.all([
        supabase
          .from("salons")
          .select("id, name, city, owner_id, rating, review_count, status")
          .eq("is_demo", false)
          .limit(1000),
        supabase.from("services").select("name, category, salon_id").limit(5000),
      ]);
      if (salons.error) throw salons.error;
      if (services.error) throw services.error;
      return { salons: salons.data ?? [], services: services.data ?? [] };
    },
  });

  const report = useMemo(
    () =>
      bookings.data && catalog.data
        ? buildPlatformReport(bookings.data, catalog.data.salons, catalog.data.services, range)
        : null,
    // range is derived from these values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings.data, catalog.data, range.from, range.to],
  );

  const download = () => {
    if (!report) return;
    const blob = new Blob([platformSalonsCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `barbar-salon-report-${range.from}-to-${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="admin-report-period">Period</Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as ReportPeriod)}>
            <SelectTrigger id="admin-report-period" className="w-44">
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
              <Label htmlFor="admin-report-from">From</Label>
              <Input
                id="admin-report-from"
                type="date"
                value={custom.from}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="admin-report-to">To</Label>
              <Input
                id="admin-report-to"
                type="date"
                value={custom.to}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
              />
            </div>
          </>
        )}
        <Button variant="outline" onClick={download} disabled={!report}>
          <Download /> Salon report CSV
        </Button>
      </div>

      {bookings.isLoading || catalog.isLoading ? (
        <ListSkeleton />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
      ) : catalog.isError ? (
        <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
      ) : report ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile icon={CalendarDays} label="Bookings" value={String(report.totals.bookings)} />
            <Tile
              icon={Award}
              label="Completed services"
              value={String(report.totals.completed)}
            />
            <Tile icon={Users} label="Customers who booked" value={String(report.totals.customers)} />
            <Tile icon={IndianRupee} label="Revenue" value={formatINR(report.totals.revenuePaise)} />
            <Tile icon={Store} label="Active salons" value={String(report.totals.activeSalons)} />
            <Tile
              icon={Store}
              label="Awaiting approval"
              value={String(report.totals.pendingSalons)}
            />
            <Tile icon={CalendarDays} label="Cancelled" value={String(report.totals.cancelled)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Highlight
              title="Most booked salon"
              value={report.mostBookedSalon?.name}
              detail={report.mostBookedSalon && `${report.mostBookedSalon.bookings} bookings`}
            />
            <Highlight
              title="Highest revenue salon"
              value={report.topRevenueSalon?.name}
              detail={report.topRevenueSalon && formatINR(report.topRevenueSalon.revenuePaise)}
            />
            <Highlight
              title="Most popular service"
              value={report.mostPopularService?.key}
              detail={
                report.mostPopularService && `${report.mostPopularService.bookings} bookings`
              }
            />
          </div>

          <section>
            <h3 className="mb-2 font-display text-lg font-semibold">Salon reports</h3>
            <div className="max-h-[28rem] overflow-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Salon</TableHead>
                    <TableHead className="text-right">Bookings</TableHead>
                    <TableHead className="text-right">Completed</TableHead>
                    <TableHead className="text-right">Cancelled</TableHead>
                    <TableHead className="text-right">Customers</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Rating</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.salons.map((s) => (
                    <TableRow key={s.salonId}>
                      <TableCell>
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {s.city} · ID {s.salonId.slice(0, 8).toUpperCase()}
                        </p>
                      </TableCell>
                      <TableCell className="text-right">{s.bookings}</TableCell>
                      <TableCell className="text-right">{s.completed}</TableCell>
                      <TableCell className="text-right">{s.cancelled}</TableCell>
                      <TableCell className="text-right">{s.customers}</TableCell>
                      <TableCell className="text-right">{formatINR(s.revenuePaise)}</TableCell>
                      <TableCell className="text-right">
                        {s.reviews ? `${s.rating.toFixed(1)} (${s.reviews})` : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <CountTable title="Service trends" rows={report.services} />
            <CountTable title="Category trends (hair, beard, facial…)" rows={report.categories} />
            <CountTable title="City-wise bookings" rows={report.cities} />
            <CountTable title="City-wise service trends" rows={report.cityCategories} />
          </section>

          <section>
            <h3 className="mb-2 font-display text-lg font-semibold">Daily report</h3>
            <div className="max-h-80 overflow-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Bookings</TableHead>
                    <TableHead className="text-right">Completed</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...report.days].reverse().map((d) => (
                    <TableRow key={d.date}>
                      <TableCell>{d.date}</TableCell>
                      <TableCell className="text-right">{d.bookings}</TableCell>
                      <TableCell className="text-right">{d.completed}</TableCell>
                      <TableCell className="text-right">{formatINR(d.revenuePaise)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
          <p className="text-xs text-muted-foreground">
            Bookings are counted by appointment date in India time. Revenue counts completed
            bookings. Salon visits, searches and logins need activity tracking, which isn't
            recorded yet.
          </p>
        </>
      ) : null}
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

function Highlight({
  title,
  value,
  detail,
}: {
  title: string;
  value: string | undefined;
  detail: string | null | undefined;
}) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="font-semibold">{value ?? "No bookings yet"}</p>
      {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
    </div>
  );
}

function CountTable({ title, rows }: { title: string; rows: CountLine[] }) {
  return (
    <div>
      <h3 className="mb-2 font-display text-lg font-semibold">{title}</h3>
      {rows.length ? (
        <div className="max-h-72 overflow-auto rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Bookings</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.key}>
                  <TableCell>{r.key}</TableCell>
                  <TableCell className="text-right">{r.bookings}</TableCell>
                  <TableCell className="text-right">{formatINR(r.revenuePaise)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No bookings in this period.</p>
      )}
    </div>
  );
}
