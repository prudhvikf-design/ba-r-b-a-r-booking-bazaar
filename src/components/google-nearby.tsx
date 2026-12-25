import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookmarkPlus, MessageCircle, Navigation, Phone, Plus, Send, Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AddSalonDialog } from "@/components/admin/admin-manage";
import { useAuth } from "@/lib/auth";
import {
  googleNearbySalons,
  googlePlacesEnabled,
  type GoogleSalon,
} from "@/lib/google-places.functions";

function digits(phone: string): string | null {
  const d = phone.replace(/\D/g, "").replace(/^0+/, "");
  const national = d.length === 12 && d.startsWith("91") ? d.slice(2) : d;
  return /^\d{10}$/.test(national) ? `91${national}` : null;
}

function inviteText(name: string): string {
  const link = `${window.location.origin}/auth?mode=signup&as=owner`;
  return `Hi ${name}! List your salon on BaRbaR for free and get online bookings from customers nearby. Register here: ${link}`;
}

/** Salons near the customer from Google, not on BaRbaR yet. Nothing here is stored. */
export function GoogleNearby({
  lat,
  lng,
  radiusKm,
  hideNames,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  /** BaRbaR salon names already shown, to avoid listing them twice. */
  hideNames: string[];
}) {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const [adding, setAdding] = useState<GoogleSalon | null>(null);
  const enabled = useQuery({
    queryKey: ["google-enabled"],
    staleTime: 10 * 60_000,
    queryFn: () => googlePlacesEnabled(),
  });
  const q = useQuery({
    queryKey: ["google-nearby", lat.toFixed(3), lng.toFixed(3), radiusKm],
    enabled: !!enabled.data?.enabled,
    staleTime: 5 * 60_000,
    queryFn: () => googleNearbySalons({ data: { lat, lng, radiusKm } }),
  });

  if (!enabled.data?.enabled) {
    return (
      <a
        className="mt-8 block text-sm text-primary underline"
        href={`https://www.google.com/maps/search/salons+and+barbers/@${lat},${lng},14z`}
        target="_blank"
        rel="noreferrer"
      >
        See more salons near you on Google Maps
      </a>
    );
  }
  const saveProspect = async (g: GoogleSalon) => {
    const { error } = await supabase.from("salon_prospects").insert({
      name: g.name,
      phone: g.phone,
      address_line: g.address || null,
      area: g.area || null,
      city: g.city || null,
      maps_url: g.mapsUrl,
      source: enabled.data?.source === "google" ? "google_maps" : "openstreetmap",
    });
    if (error && error.code !== "23505") toast.error("Couldn't save");
    else toast.success(error ? "Already in your invite list" : "Saved to Admin → Invite list");
  };
  const hide = new Set(hideNames.map((n) => n.trim().toLowerCase()));
  const rows = (q.data ?? []).filter((g) => !hide.has(g.name.trim().toLowerCase()));
  if (!rows.length) {
    return (
      <a
        className="mt-8 block text-sm text-primary underline"
        href={`https://www.google.com/maps/search/salons+and+barbers/@${lat},${lng},14z`}
        target="_blank"
        rel="noreferrer"
      >
        See more salons near you on Google Maps
      </a>
    );
  }

  return (
    <section className="mt-10" aria-labelledby="google-nearby">
      <h2 id="google-nearby" className="font-display text-2xl font-black tracking-tight">
        More salons nearby
      </h2>
      <p className="text-sm text-muted-foreground">
        Not on BaRbaR yet, so they can't be booked here. Call them, get directions, or invite them
        to join.
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((g) => {
          const wa = g.phone ? digits(g.phone) : null;
          return (
            <li key={g.placeId} className="rounded-xl border border-border bg-card p-4">
              <p className="font-semibold">{g.name}</p>
              <p className="text-sm text-muted-foreground">{g.address}</p>
              <p className="mt-1 flex items-center gap-2 text-sm">
                {g.rating != null && (
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-3.5 fill-current text-amber-500" aria-hidden="true" />
                    {g.rating.toFixed(1)} ({g.ratings}) on Google
                  </span>
                )}
                {g.openNow != null && (
                  <span className={g.openNow ? "text-success" : "text-muted-foreground"}>
                    {g.openNow ? "Open now" : "Closed now"}
                  </span>
                )}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {g.phone && (
                  <Button asChild size="sm" variant="outline">
                    <a href={`tel:${g.phone.replace(/\s/g, "")}`}>
                      <Phone /> Call
                    </a>
                  </Button>
                )}
                <Button asChild size="sm" variant="outline">
                  <a href={g.mapsUrl} target="_blank" rel="noreferrer">
                    <Navigation /> Directions
                  </a>
                </Button>
                {wa && (
                  <Button asChild size="sm" variant="goldOutline">
                    <a
                      href={`https://wa.me/${wa}?text=${encodeURIComponent(inviteText(g.name))}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle /> Invite on WhatsApp
                    </a>
                  </Button>
                )}
                {g.phone && (
                  <Button asChild size="sm" variant="ghost">
                    <a href={`sms:${g.phone.replace(/\s/g, "")}?body=${encodeURIComponent(inviteText(g.name))}`}>
                      <Send /> Invite by SMS
                    </a>
                  </Button>
                )}
                {isAdmin && (
                  <Button size="sm" variant="outline" onClick={() => void saveProspect(g)}>
                    <BookmarkPlus /> Save to invite list
                  </Button>
                )}
                {isAdmin && (
                  <Button size="sm" variant="hero" onClick={() => setAdding(g)}>
                    <Plus /> Quick add
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-right text-xs text-muted-foreground">
        {enabled.data?.source === "google" ? (
          "Powered by Google"
        ) : (
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>
        )}
      </p>
      {isAdmin && (
        <AddSalonDialog
          open={!!adding}
          onOpenChange={(o) => !o && setAdding(null)}
          prefill={
            adding
              ? {
                  name: adding.name,
                  city: adding.city,
                  area: adding.area,
                  addressLine: adding.address,
                  phone: adding.phone ?? "",
                }
              : undefined
          }
        />
      )}
    </section>
  );
}
