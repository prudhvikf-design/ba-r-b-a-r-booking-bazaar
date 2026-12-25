import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatINR } from "@/lib/format";
import { istDate, offerBadge, offerPricePaise } from "@/lib/offers";

interface OfferRow {
  id: string;
  title: string;
  description: string | null;
  discount_percent: number | null;
  discount_paise: number | null;
  promotional_price_paise: number | null;
  ends_at: string;
  salons: { name: string; slug: string; area: string; city: string } | null;
  services: { name: string; price_paise: number } | null;
}

/** Live offers, for one salon or across all salons. Renders nothing when there are none. */
export function OffersList({
  salonId,
  title = "Today's offers",
}: {
  salonId?: string | undefined;
  title?: string;
}) {
  const q = useQuery({
    queryKey: ["offers", "live", salonId ?? "all"],
    queryFn: async (): Promise<OfferRow[]> => {
      // Row security returns only active offers within their dates at active salons.
      let query = supabase
        .from("offers")
        .select(
          "id, title, description, discount_percent, discount_paise, promotional_price_paise, ends_at, salons(name, slug, area, city), services(name, price_paise)",
        )
        .order("ends_at")
        .limit(12);
      if (salonId) query = query.eq("salon_id", salonId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as OfferRow[];
    },
  });

  if (!q.data?.length) return null;
  return (
    <section aria-labelledby={`offers-${salonId ?? "all"}`}>
      <h2
        id={`offers-${salonId ?? "all"}`}
        className="mb-3 flex items-center gap-2 font-display text-2xl font-black tracking-tight"
      >
        <Tag className="size-5 text-primary" aria-hidden="true" /> {title}
      </h2>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {q.data.map((o) => {
          const card = (
            <div className="h-full w-64 shrink-0 snap-start rounded-xl border border-primary/30 bg-primary/5 p-4">
              <span className="inline-block rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                {offerBadge(o)}
              </span>
              <p className="mt-2 font-semibold">{o.title}</p>
              {o.services && (
                <p className="text-sm">
                  {o.services.name}: <s className="text-muted-foreground">{formatINR(o.services.price_paise)}</s>{" "}
                  <span className="font-semibold">
                    {formatINR(offerPricePaise(o, o.services.price_paise))}
                  </span>
                </p>
              )}
              {!salonId && o.salons && (
                <p className="mt-1 truncate text-sm text-muted-foreground">
                  {o.salons.name} · {o.salons.area}
                </p>
              )}
              {o.description && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{o.description}</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Valid until {istDate(o.ends_at)}</p>
            </div>
          );
          return o.salons && !salonId ? (
            <Link key={o.id} to="/salons/$slug" params={{ slug: o.salons.slug }} className="block">
              {card}
            </Link>
          ) : (
            <div key={o.id}>{card}</div>
          );
        })}
      </div>
    </section>
  );
}
