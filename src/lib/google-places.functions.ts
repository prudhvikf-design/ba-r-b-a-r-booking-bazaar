import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Live "salons near you" from Google Places, shown alongside BaRbaR listings.
 * Results are fetched per request and never saved to the BaRbaR database, as
 * Google's terms require. Switched off until GOOGLE_MAPS_API_KEY is set in Vercel.
 */
export interface GoogleSalon {
  placeId: string;
  name: string;
  address: string;
  area: string;
  city: string;
  rating: number | null;
  ratings: number;
  phone: string | null;
  openNow: boolean | null;
  mapsUrl: string;
}

/** Google when a key is set, otherwise free OpenStreetMap data (no key needed). */
export const googlePlacesEnabled = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: true,
  source: (process.env["GOOGLE_MAPS_API_KEY"] ? "google" : "osm") as "google" | "osm",
}));

type OsmEl = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

async function osmNearby(lat: number, lng: number, radiusKm: number): Promise<GoogleSalon[]> {
  const r = Math.round(radiusKm * 1000);
  const sel = `["shop"~"^(hairdresser|barber|beauty)$"]["name"](around:${r},${lat},${lng})`;
  const query = `[out:json][timeout:20];(node${sel};way${sel};);out center tags 60;`;
  // Try the main OpenStreetMap server first, then a public mirror if it is busy.
  const servers = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  let json: { elements?: OsmEl[] } | null = null;
  for (const url of servers) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "BaRbaR/1.0 (ba-r-b-a-r-booking-bazaar.vercel.app)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      json = (await res.json()) as { elements?: OsmEl[] };
      break;
    } catch {
      // try the next server
    }
  }
  if (!json) throw new Error("Couldn't load nearby salons right now");
  const dist = (a: number, b: number) => (a - lat) ** 2 + ((b - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return (json.elements ?? [])
    .map((e) => {
      const t = e.tags ?? {};
      const la = e.lat ?? e.center?.lat ?? lat;
      const lo = e.lon ?? e.center?.lon ?? lng;
      const area = t["addr:suburb"] ?? t["addr:neighbourhood"] ?? "";
      const city = t["addr:city"] ?? "";
      const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
      return {
        d: dist(la, lo),
        g: {
          placeId: `osm-${e.type}-${e.id}`,
          name: t["name"] ?? "Salon",
          address: [street, area, city].filter(Boolean).join(", "),
          area,
          city,
          rating: null,
          ratings: 0,
          phone: t["phone"] ?? t["contact:phone"] ?? t["contact:mobile"] ?? null,
          openNow: null,
          mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}`,
        } satisfies GoogleSalon,
      };
    })
    .sort((a, b) => a.d - b.d)
    .slice(0, 20)
    .map((x) => x.g);
}

const input = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().min(1).max(50),
});

type Place = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  googleMapsUri?: string;
  currentOpeningHours?: { openNow?: boolean };
  addressComponents?: { longText?: string; types?: string[] }[];
};

export const googleNearbySalons = createServerFn({ method: "POST" })
  .inputValidator((data: z.input<typeof input>) => input.parse(data))
  .handler(async ({ data }): Promise<GoogleSalon[]> => {
    const key = process.env["GOOGLE_MAPS_API_KEY"];
    if (!key) return osmNearby(data.lat, data.lng, data.radiusKm);
    const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.googleMapsUri,places.currentOpeningHours.openNow,places.addressComponents",
      },
      body: JSON.stringify({
        includedTypes: ["hair_salon", "barber_shop", "beauty_salon"],
        maxResultCount: 20,
        rankPreference: "DISTANCE",
        locationRestriction: {
          circle: { center: { latitude: data.lat, longitude: data.lng }, radius: data.radiusKm * 1000 },
        },
      }),
    });
    if (!res.ok) throw new Error("Couldn't load nearby salons from Google right now");
    const json = (await res.json()) as { places?: Place[] };
    const part = (p: Place, ...types: string[]) =>
      p.addressComponents?.find((c) => types.some((t) => c.types?.includes(t)))?.longText ?? "";
    return (json.places ?? []).map((p) => ({
      placeId: p.id,
      name: p.displayName?.text ?? "Salon",
      address: p.shortFormattedAddress ?? p.formattedAddress ?? "",
      area: part(p, "sublocality_level_1", "sublocality", "neighborhood"),
      city: part(p, "locality", "administrative_area_level_3"),
      rating: p.rating ?? null,
      ratings: p.userRatingCount ?? 0,
      phone: p.nationalPhoneNumber ?? null,
      openNow: p.currentOpeningHours?.openNow ?? null,
      mapsUrl: p.googleMapsUri ?? `https://www.google.com/maps/place/?q=place_id:${p.id}`,
    }));
  });
