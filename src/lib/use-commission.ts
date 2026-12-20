import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { COMMISSION_RATE, percentLabel } from "@/lib/commission";

/** The platform commission rate set by the admin (defaults to 10%). */
export function useCommissionRate(): { rate: number; label: string } {
  const q = useQuery({
    queryKey: ["platform-settings", "commission_percent"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "commission_percent")
        .maybeSingle();
      if (error) throw error;
      const pct = Number(data?.value);
      return Number.isFinite(pct) && pct >= 0 && pct <= 50 ? pct / 100 : COMMISSION_RATE;
    },
  });
  const rate = q.data ?? COMMISSION_RATE;
  return { rate, label: percentLabel(rate) };
}
