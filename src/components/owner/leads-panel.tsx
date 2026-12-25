import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Percent, Search, CalendarCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, ListSkeleton } from "@/components/states";
import { addDaysToDateString, istDateString } from "@/lib/format";

interface Leads {
  views: number;
  bookings: number;
  completed: number;
  city_searches: number;
  searched_categories: { category: string; n: number }[];
  popular_services: { service: string; n: number }[];
  daily: { day: string; views: number; bookings: number }[];
}

/** Salon leads: visits, searches in the city, bookings and conversion. Counts only. */
export function LeadsPanel({ salonId }: { salonId: string }) {
  const [days, setDays] = useState(30);
  const to = istDateString();
  const from = addDaysToDateString(to, -(days - 1));
  const q = useQuery({
    queryKey: ["owner", "leads", salonId, from, to],
    queryFn: async (): Promise<Leads> => {
      const { data, error } = await supabase.rpc("salon_leads", {
        _salon_id: salonId,
        _from: from,
        _to: to,
      });
      if (error) throw error;
      return data as unknown as Leads;
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Last</span>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="w-32" aria-label="Period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[7, 30, 90].map((d) => (
              <SelectItem key={d} value={String(d)}>
                {d} days
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {q.isLoading ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile icon={Eye} label="Salon page visits" value={q.data.views} />
            <Tile icon={CalendarCheck} label="Bookings made" value={q.data.bookings} />
            <Tile
              icon={Percent}
              label="Visit → booking"
              value={q.data.views ? `${Math.round((q.data.bookings / q.data.views) * 1000) / 10}%` : "—"}
            />
            <Tile icon={Search} label="Searches in your city" value={q.data.city_searches} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <CountList title="What people search for" rows={q.data.searched_categories.map((r) => [r.category, r.n])} />
            <CountList title="Your most booked services" rows={q.data.popular_services.map((r) => [r.service, r.n])} />
          </div>
          <CountList
            title="Daily visits / bookings"
            rows={[...q.data.daily].reverse().map((d) => [d.day, `${d.views} / ${d.bookings}`])}
          />
          <p className="text-xs text-muted-foreground">
            Visits and searches are counted anonymously. Customer details appear only on bookings.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Tile({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Icon className="size-4 text-primary" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-black tracking-tight">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function CountList({ title, rows }: { title: string; rows: [string, string | number][] }) {
  return (
    <div>
      <h3 className="mb-2 font-display text-lg font-semibold">{title}</h3>
      {rows.length ? (
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card text-sm">
          {rows.map(([k, v]) => (
            <li key={k} className="flex justify-between gap-2 px-4 py-2">
              <span>{k}</span>
              <span className="font-medium">{v}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No data yet.</p>
      )}
    </div>
  );
}
