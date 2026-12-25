import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatLongDate } from "@/lib/format";

/** Published customer reviews for a salon, newest first. */
export function SalonReviews({ salonId }: { salonId: string }) {
  const q = useQuery({
    queryKey: ["salon", "reviews", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("id, rating, rating_scale, body, photo_urls, video_urls, created_at, staff(name)")
        .eq("salon_id", salonId)
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!q.data?.length) return null;
  return (
    <section aria-labelledby="reviews">
      <h2 id="reviews" className="font-display text-2xl font-black tracking-tight">
        Reviews
      </h2>
      <ul className="mt-4 space-y-3">
        {q.data.map((r) => (
          <li key={r.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm">
              <Star className="size-4 fill-primary text-primary" aria-hidden="true" />
              <span className="font-semibold">
                {r.rating}/{r.rating_scale === "ten" ? 10 : 5}
              </span>
              {r.staff?.name && <span className="text-muted-foreground">· with {r.staff.name}</span>}
              <span className="ml-auto text-xs text-muted-foreground">{formatLongDate(r.created_at)}</span>
            </div>
            {r.body && <p className="mt-2 text-sm">{r.body}</p>}
            {r.photo_urls.length > 0 && (
              <div className="mt-2 flex gap-2 overflow-x-auto">
                {r.photo_urls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer">
                    <img src={u} alt="Customer photo" className="size-20 rounded-lg object-cover" loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            {r.video_urls[0] && (
              <video src={r.video_urls[0]} controls preload="none" className="mt-2 max-h-56 rounded-lg" />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
