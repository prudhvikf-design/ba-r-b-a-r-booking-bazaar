import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Live, app-wide settings edited on the backend dashboard. Stored as one row
 * (key = "global") in public.app_settings and pushed to every open customer,
 * salon owner and admin screen through Supabase realtime, so changes apply
 * without a new app release. Until the table exists, defaults are used.
 */
export interface AppSettings {
  announcement: { active: boolean; text: string; level: "info" | "warning" };
  maintenance: { active: boolean; message: string };
  features: {
    /** Customers can create new bookings. */
    bookingsOpen: boolean;
    /** Customers must verify a mobile number by OTP before browsing salons. */
    requirePhoneOtp: boolean;
    /** Show the "pay online" option when payments are set up. */
    onlinePayments: boolean;
  };
  support: { email: string; phone: string };
}

export const DEFAULT_SETTINGS: AppSettings = {
  announcement: { active: false, text: "", level: "info" },
  maintenance: { active: false, message: "BaRbaR is being updated. Please check back in a few minutes." },
  features: { bookingsOpen: true, requirePhoneOtp: true, onlinePayments: false },
  support: { email: "", phone: "" },
};

/** Fills in anything missing so older rows keep working as settings are added. */
export function mergeSettings(value: unknown): AppSettings {
  const v = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof AppSettings, Record<string, unknown>>>;
  return {
    announcement: { ...DEFAULT_SETTINGS.announcement, ...(v.announcement as Partial<AppSettings["announcement"]>) },
    maintenance: { ...DEFAULT_SETTINGS.maintenance, ...(v.maintenance as Partial<AppSettings["maintenance"]>) },
    features: { ...DEFAULT_SETTINGS.features, ...(v.features as Partial<AppSettings["features"]>) },
    support: { ...DEFAULT_SETTINGS.support, ...(v.support as Partial<AppSettings["support"]>) },
  };
}

// app_settings is created through Lovable; it is not in the generated types yet.
const db = supabase as unknown as SupabaseClient;
const KEY = ["app-settings"] as const;

export async function fetchAppSettings(): Promise<{ settings: AppSettings; tableReady: boolean; updatedAt: string | null }> {
  const { data, error } = await db.from("app_settings").select("value, updated_at").eq("key", "global").maybeSingle();
  if (error) return { settings: DEFAULT_SETTINGS, tableReady: false, updatedAt: null };
  const row = data as { value: unknown; updated_at: string } | null;
  return { settings: mergeSettings(row?.value), tableReady: true, updatedAt: row?.updated_at ?? null };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const { error } = await db.from("app_settings").upsert({ key: "global", value: settings }, { onConflict: "key" });
  if (error) throw error;
}

/** Current settings, kept live: any change on the backend dashboard reaches open screens within a second or two. */
export function useAppSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: fetchAppSettings, staleTime: 60_000, refetchOnWindowFocus: true });
  const ready = q.data?.tableReady ?? false;
  useEffect(() => {
    if (!ready) return;
    const channel = supabase
      .channel("app-settings")
      .on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, () => {
        void qc.invalidateQueries({ queryKey: KEY });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ready, qc]);
  return { settings: q.data?.settings ?? DEFAULT_SETTINGS, tableReady: ready, updatedAt: q.data?.updatedAt ?? null, loading: q.isLoading };
}
