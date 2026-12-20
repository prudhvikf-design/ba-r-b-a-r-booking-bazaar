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

export const googlePlacesEnabled = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: !!process.env["GOOGLE_MAPS_API_KEY"],
}));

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
    if (!key) return [];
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
