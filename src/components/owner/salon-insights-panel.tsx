import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { CalendarCheck, IndianRupee, TrendingUp, UserX } from "lucide-react";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { EmptyState } from "@/components/states";
import { WEEKDAYS, formatINR } from "@/lib/format";
import { salonInsights, type InsightBooking } from "@/lib/salon-insights";

const chartConfig = {
  earnings: { label: "Earnings (₹)", color: "var(--primary)" },
} satisfies ChartConfig;

export function SalonInsightsPanel({ rows }: { rows: InsightBooking[] }) {
  if (!rows.length) {
    return (
      <EmptyState
        icon={<TrendingUp className="size-5" />}
        title="No bookings yet"
        description="Insights appear after your first appointments."
      />
    );
  }
  const s = salonInsights(rows);
  const series = s.daily.map((d) => ({
    day: new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${d.date}T00:00:00Z`)),
    earnings: d.earningsPaise / 100,
  }));
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          icon={IndianRupee}
          label="Earned this month"
          value={formatINR(s.monthEarningsPaise)}
        />
        <Tile icon={CalendarCheck} label="Completed this month" value={String(s.monthCompleted)} />
        <Tile icon={UserX} label="No-show rate" value={pct(s.noShowRate)} />
        <Tile
          icon={TrendingUp}
          label="Busiest day"
          value={s.busiestWeekday === null ? "—" : WEEKDAYS[s.busiestWeekday]!}
        />
      </div>

      <section
        className="rounded-xl border border-border bg-card p-4"
        aria-labelledby="earnings-chart"
      >
        <h3 id="earnings-chart" className="mb-1 font-semibold">
          Earnings, last 30 days
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Completed appointments only. Payments are collected at the salon.
        </p>
        <ChartContainer config={chartConfig} className="h-56 w-full">
          <BarChart data={series} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(v: number) => `₹${v}`}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="earnings" fill="var(--color-earnings)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Ranked
          title="Top services"
          empty="No completed services yet"
          items={s.topServices.map((x) => ({
            name: x.name,
            detail: `${x.count} · ${formatINR(x.earningsPaise)}`,
          }))}
        />
        <Ranked
          title="Busiest team members"
          empty="No visits assigned to team members yet"
          items={s.topStaff.map((x) => ({
            name: x.name,
            detail: `${x.count} visit${x.count === 1 ? "" : "s"}`,
          }))}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Cancellation rate: {pct(s.cancelRate)} of all bookings.
      </p>
    </div>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof TrendingUp;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Icon className="size-4 text-primary" aria-hidden="true" />
      <p className="mt-2 truncate font-display text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Ranked({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: { name: string; detail: string }[];
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {items.map((it, i) => (
            <li key={it.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate">
                <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                {it.name}
              </span>
              <span className="shrink-0 text-muted-foreground">{it.detail}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
