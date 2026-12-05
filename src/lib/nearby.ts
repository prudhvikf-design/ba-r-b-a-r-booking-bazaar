/** City aliases people and map services use for the same place. */
const ALIASES: Record<string, string> = {
  bangalore: "bengaluru",
  "bengaluru urban": "bengaluru",
  bombay: "mumbai",
  "mumbai suburban": "mumbai",
  madras: "chennai",
  calcutta: "kolkata",
  gurgaon: "gurugram",
  "new delhi": "delhi",
  poona: "pune",
  trivandrum: "thiruvananthapuram",
  vizag: "visakhapatnam",
  "hyderabad district": "hyderabad",
};

const norm = (s: string) => {
  const k = s
    .trim()
    .toLowerCase()
    .replace(/\s+(city|district|metropolitan region)$/, "");
  return ALIASES[k] ?? k;
};

/** Picks the BaRbaR city that matches any of the place names for the user's location. */
export function matchCity(
  placeNames: readonly (string | undefined)[],
  cities: readonly string[],
): string | null {
  const byNorm = new Map(cities.map((c) => [norm(c), c]));
  for (const name of placeNames) {
    if (!name) continue;
    const hit = byNorm.get(norm(name));
    if (hit) return hit;
  }
  return null;
}

/** Turns coordinates into place names (city, district, state) using OpenStreetMap's free geocoder. */
export async function placeNamesAt(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<{ names: string[]; area?: string }> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=en&lat=${lat}&lon=${lon}`;
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error("Could not look up your location. Pick your city instead.");
  const json = (await res.json()) as { address?: Record<string, string> };
  const a = json.address ?? {};
  const names = [
    a["city"],
    a["town"],
    a["city_district"],
    a["state_district"],
    a["county"],
    a["village"],
  ].filter((v): v is string => !!v);
  const area = a["suburb"] ?? a["neighbourhood"] ?? a["city_district"];
  return { names, ...(area ? { area } : {}) };
}

/** Browser location as a promise. */
export function currentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error("Location isn't supported by this browser."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      () => reject(new Error("Location permission was denied. Pick your city instead.")),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  });
}
