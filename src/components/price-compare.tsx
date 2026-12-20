import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatDuration, formatINR } from "@/lib/format";

interface CompareRow {
  id: string;
  name: string;
  price_paise: number;
  duration_min: number;
  salons: { name: string; slug: string; area: string; city: string; rating: number | null } | null;
}

/** Service-wise price comparison across live salons for one category. */
export function PriceCompare({ category, city }: { category: string; city?: string | undefined }) {
  const q = useQuery({
    queryKey: ["compare", category, city ?? ""],
    queryFn: async (): Promise<CompareRow[]> => {
      let query = supabase
        .from("services")
        .select(
          "id, name, price_paise, duration_min, salons!inner(name, slug, area, city, rating, status, is_demo)",
        )
        .eq("category", category)
        .eq("is_active", true)
        .eq("salons.status", "active")
        .eq("salons.is_demo", false)
        .order("price_paise")
        .limit(30);
      if (city) query = query.ilike("salons.city", city);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as CompareRow[];
    },
  });

  if (q.isLoading || q.isError || !q.data?.length) return null;
  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-4">
      <h2 className="font-display text-lg font-semibold">
        Compare {category.toLowerCase()} prices{city ? ` in ${city}` : ""}
      </h2>
      <p className="text-xs text-muted-foreground">Cheapest first</p>
      <ul className="mt-3 divide-y divide-border">
        {q.data.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.name}</p>
              {r.salons && (
                <Link
                  to="/salons/$slug"
                  params={{ slug: r.salons.slug }}
                  className="block truncate text-sm text-primary hover:underline"
                >
                  {r.salons.name} · {r.salons.area}
                  {r.salons.rating ? ` · ★ ${Number(r.salons.rating).toFixed(1)}` : ""}
                </Link>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold">{formatINR(r.price_paise)}</p>
              <p className="text-xs text-muted-foreground">{formatDuration(r.duration_min)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
