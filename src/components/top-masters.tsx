import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ListSkeleton } from "@/components/states";
import { initials } from "@/lib/format";

/** Stylists ranked by customer reviews (out of 5), optionally in one city. */
export function TopMasters({ city }: { city?: string | undefined }) {
  const q = useQuery({
    queryKey: ["top-masters", city ?? ""],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("top_masters", {
        ...(city ? { _city: city } : {}),
        _limit: 30,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (q.isLoading) return <ListSkeleton />;
  if (!q.data?.length)
    return (
      <EmptyState
        title="No rated masters yet"
        description="Masters appear here once customers review them after a visit."
      />
    );
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((m, i) => (
        <li key={m.staff_id}>
          <Link
            to="/salons/$slug"
            params={{ slug: m.salon_slug }}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/50"
          >
            <span className="w-5 text-sm font-semibold text-muted-foreground">{i + 1}</span>
            {m.avatar_url ? (
              <img src={m.avatar_url} alt="" className="size-12 rounded-full object-cover" />
            ) : (
              <span className="grid size-12 place-items-center rounded-full bg-gold-gradient font-display font-bold text-primary-foreground">
                {initials(m.name)}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{m.name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {m.title ?? "Stylist"}
                {m.years_experience != null ? ` · ${m.years_experience} yrs` : ""} · {m.salon_name}, {m.area}
              </span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold text-primary">
              <Star className="size-4 fill-current" aria-hidden="true" /> {Number(m.rating).toFixed(1)}
              <span className="font-normal text-muted-foreground">({m.reviews})</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
