import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, ListSkeleton } from "@/components/states";
import { addDaysToDateString, formatINR, istDateString, rupeesToPaise } from "@/lib/format";
import { commissionPaise } from "@/lib/commission";
import { useCommissionRate } from "@/lib/use-commission";
import { rangeToUtcBounds } from "@/lib/staff-report";
import { errorMessage } from "@/lib/errors";

const METHOD_LABEL: Record<string, string> = {
  pay_at_salon: "Pay at salon",
  cash: "Cash",
  upi: "UPI",
  online: "Online",
};

/** Revenue, payment breakdown, tips, running costs and profit for one salon. */
export function RevenuePanel({ salonId }: { salonId: string }) {
  const qc = useQueryClient();
  const commission = useCommissionRate();
  const [days, setDays] = useState(30);
  const to = istDateString();
  const from = addDaysToDateString(to, -(days - 1));
  const { startIso, endIso } = rangeToUtcBounds({ from, to });

  const data = useQuery({
    queryKey: ["owner", "revenue", salonId, from, to],
    queryFn: async () => {
      const [bookings, tips, costs] = await Promise.all([
        supabase
          .from("bookings")
          .select("price_paise, payment_method, status, discount_paise")
          .eq("salon_id", salonId)
          .eq("status", "completed")
          .gte("start_at", startIso)
          .lt("start_at", endIso)
          .limit(5000),
        supabase
          .from("tips")
          .select("amount_paise")
          .eq("salon_id", salonId)
          .gte("created_at", startIso)
          .lt("created_at", endIso),
        supabase
          .from("salon_costs")
          .select("*")
          .eq("salon_id", salonId)
          .gte("cost_date", from)
          .lte("cost_date", to)
          .order("cost_date", { ascending: false }),
      ]);
      if (bookings.error) throw bookings.error;
      if (tips.error) throw tips.error;
      if (costs.error) throw costs.error;
      return { bookings: bookings.data ?? [], tips: tips.data ?? [], costs: costs.data ?? [] };
    },
  });

  const [cost, setCost] = useState({ description: "", amount: "", date: to, category: "operating" });
  const addCost = useMutation({
    mutationFn: async () => {
      const paise = rupeesToPaise(cost.amount);
      if (cost.description.trim().length < 2) throw new Error("Describe the cost");
      if (paise === null) throw new Error("Enter a valid amount");
      const { error } = await supabase.from("salon_costs").insert({
        salon_id: salonId,
        description: cost.description.trim(),
        amount_paise: paise,
        cost_date: cost.date,
        category: cost.category,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setCost((c) => ({ ...c, description: "", amount: "" }));
      qc.invalidateQueries({ queryKey: ["owner", "revenue", salonId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const delCost = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("salon_costs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["owner", "revenue", salonId] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (data.isLoading) return <ListSkeleton />;
  if (data.isError) return <ErrorState error={data.error} onRetry={() => data.refetch()} />;
  const d = data.data!;
  const revenue = d.bookings.reduce((s, b) => s + b.price_paise, 0);
  const fee = d.bookings.reduce((s, b) => s + commissionPaise(b.price_paise, commission.rate), 0);
  const discounts = d.bookings.reduce((s, b) => s + (b.discount_paise ?? 0), 0);
  const tips = d.tips.reduce((s, t) => s + t.amount_paise, 0);
  const costs = d.costs.reduce((s, c) => s + c.amount_paise, 0);
  const profit = revenue + tips - fee - costs;
  const byMethod = new Map<string, { n: number; paise: number }>();
  for (const b of d.bookings) {
    const k = b.payment_method;
    const cur = byMethod.get(k) ?? { n: 0, paise: 0 };
    byMethod.set(k, { n: cur.n + 1, paise: cur.paise + b.price_paise });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Last</span>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="w-32" aria-label="Period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[7, 30, 90, 365].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n} days
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 text-sm">
        <Line label={`Service revenue (${d.bookings.length} completed)`} value={revenue} />
        <Line label="Tips" value={tips} />
        <Line label={`BaRbaR fee (${commission.label})`} value={-fee} />
        <Line label="Running costs" value={-costs} />
        <div className="gold-rule my-2" />
        <Line label="Profit" value={profit} strong />
      </div>

      <section>
        <h3 className="mb-2 font-display text-lg font-semibold">Payment breakdown</h3>
        {byMethod.size ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {[...byMethod.entries()].map(([k, v]) => (
              <li key={k} className="flex justify-between px-4 py-2">
                <span>
                  {METHOD_LABEL[k] ?? k} · {v.n}
                </span>
                <span className="font-medium">{formatINR(v.paise)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No completed bookings in this period.</p>
        )}
      </section>

      <section>
        <h3 className="mb-2 font-display text-lg font-semibold">Running costs</h3>
        <div className="grid gap-2 sm:grid-cols-[1fr_120px_150px_auto]">
          <Input
            placeholder="Rent, salaries, products…"
            value={cost.description}
            maxLength={160}
            onChange={(e) => setCost({ ...cost, description: e.target.value })}
            aria-label="Cost description"
          />
          <Input
            placeholder="₹ amount"
            inputMode="decimal"
            value={cost.amount}
            onChange={(e) => setCost({ ...cost, amount: e.target.value })}
            aria-label="Cost amount in rupees"
          />
          <Input
            type="date"
            value={cost.date}
            onChange={(e) => setCost({ ...cost, date: e.target.value })}
            aria-label="Cost date"
          />
          <Button variant="hero" disabled={addCost.isPending} onClick={() => addCost.mutate()}>
            Add cost
          </Button>
        </div>
        {d.costs.length > 0 && (
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {d.costs.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2">
                <span className="min-w-0 truncate">
                  {c.cost_date} · {c.description}
                </span>
                <span className="flex items-center gap-1">
                  <span className="font-medium">{formatINR(c.amount_paise)}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${c.description}`}
                    onClick={() => delCost.mutate(c.id)}
                  >
                    <Trash2 />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Offer discounts given in this period: {formatINR(discounts)} (already taken off the revenue
        above).
      </p>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between py-1 ${strong ? "text-base font-bold" : ""}`}>
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className={value < 0 ? "text-destructive" : ""}>
        {value < 0 ? `− ${formatINR(-value)}` : formatINR(value)}
      </span>
    </div>
  );
}
