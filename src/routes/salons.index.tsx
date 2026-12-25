import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SalonCard } from "@/components/salon-card";
import { TopMasters } from "@/components/top-masters";
import { GoogleNearby } from "@/components/google-nearby";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { citiesQuery, nearbySalonsQuery, salonSearchQuery, type SalonSearch } from "@/lib/queries";
import { SERVICE_CATEGORIES, type SalonGender } from "@/lib/types";

const GENDERS: SalonGender[] = ["men", "women", "unisex"];
const SORTS = ["rating", "masters", "price", "price_desc", "reviews", "name"] as const;

export const Route = createFileRoute("/salons/")({
  validateSearch: (s: Record<string, unknown>): SalonSearch => ({
    q: typeof s["q"] === "string" && s["q"] ? s["q"].slice(0, 60) : undefined,
    city: typeof s["city"] === "string" && s["city"] ? s["city"].slice(0, 60) : undefined,
    gender: GENDERS.includes(s["gender"] as SalonGender) ? (s["gender"] as SalonGender) : undefined,
    category:
      typeof s["category"] === "string" && SERVICE_CATEGORIES.includes(s["category"])
        ? s["category"]
        : undefined,
    sort: SORTS.includes(s["sort"] as (typeof SORTS)[number])
      ? (s["sort"] as SalonSearch["sort"])
      : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Find salons & barbers near you — BaRbaR" },
      {
        name: "description",
        content:
          "Browse salons and barbers by city, area, service and price. Book online in seconds.",
      },
      { property: "og:title", content: "Find salons & barbers near you — BaRbaR" },
      {
        property: "og:description",
        content: "Browse salons and barbers by city, area, service and price.",
      },
    ],
  }),
  component: SalonsPage,
});

const ALL = "__all";

function SalonsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/salons/" });
  const [q, setQ] = useState(search.q ?? "");
  const [showFilters, setShowFilters] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [radius, setRadius] = useState(10);
  const [locating, setLocating] = useState(false);
  const searchResults = useQuery({ ...salonSearchQuery(search), enabled: !coords });
  const nearby = useQuery({
    ...nearbySalonsQuery(coords?.lat ?? 0, coords?.lng ?? 0, radius),
    enabled: !!coords,
  });
  const results = coords ? nearby : searchResults;
  const cities = useQuery(citiesQuery());

  // Anonymous search analytics for salon owners and admins (no personal data).
  useEffect(() => {
    if (!search.q && !search.category && !search.city) return;
    void supabase.rpc("track_salon_event", {
      _event: "search",
      ...(search.category ? { _service_category: search.category } : {}),
      ...(search.city ? { _city: search.city } : {}),
    });
  }, [search.q, search.category, search.city]);

  const findNearMe = () => {
    if (!navigator.geolocation) {
      toast.error("Location isn't available on this device");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
        toast.error("Allow location access to see salons near you.");
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  };

  useEffect(() => setQ(search.q ?? ""), [search.q]);

  const update = (patch: Partial<SalonSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    update({ q: q.trim() || undefined });
  };
  const hasFilters = !!(search.q || search.city || search.gender || search.category);

  return (
    <div className="container-page py-8">
      <div className="relative isolate -mx-4 mb-6 overflow-hidden bg-[oklch(0.16_0.05_255)] px-6 py-8 text-white sm:mx-0 sm:rounded-3xl sm:px-10 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 -z-10 size-64 rounded-full bg-sky-500/25 blur-3xl" />
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-sky-300">Book your chair</p>
        <h1 className="mt-2 font-display text-4xl font-black tracking-tight sm:text-5xl">
          Find your{" "}
          <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">salon</span>
        </h1>
        <p className="mt-2 font-semibold text-white/85">
        {search.city ? `Salons in ${search.city}` : "Salons and barbers across India"}
        {search.category ? ` offering ${search.category.toLowerCase()} services` : ""}
      </p>
      </div>

      <form onSubmit={onSubmit} role="search" className="mt-6 flex gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by salon, area or city"
            className="h-11 pl-9"
            aria-label="Search salons"
            maxLength={60}
          />
        </div>
        <Button type="submit" variant="hero" size="lg">
          Search
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="md:hidden"
          aria-expanded={showFilters}
          aria-controls="filters"
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal /> <span className="sr-only">Filters</span>
        </Button>
      </form>

      <div
        id="filters"
        className={`mt-4 grid-cols-2 gap-3 md:grid md:grid-cols-4 ${showFilters ? "grid" : "hidden"}`}
      >
        <FilterSelect
          label="City"
          value={search.city}
          options={(cities.data ?? []).map((c) => ({ value: c, label: c }))}
          onChange={(v) => update({ city: v })}
        />
        <FilterSelect
          label="For"
          value={search.gender}
          options={[
            { value: "men", label: "Men" },
            { value: "women", label: "Women" },
            { value: "unisex", label: "Unisex only" },
          ]}
          onChange={(v) => update({ gender: v as SalonGender | undefined })}
        />
        <FilterSelect
          label="Service"
          value={search.category}
          options={SERVICE_CATEGORIES.map((c) => ({ value: c, label: c }))}
          onChange={(v) => update({ category: v })}
        />
        <div className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Sort by</span>
          <Select
            value={search.sort ?? "rating"}
            onValueChange={(v) => update({ sort: v as SalonSearch["sort"] })}
          >
            <SelectTrigger aria-label="Sort by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="rating">Top rated</SelectItem>
              <SelectItem value="masters">Top-rated masters</SelectItem>
              <SelectItem value="reviews">Most reviewed</SelectItem>
              <SelectItem value="price">Lowest price</SelectItem>
              <SelectItem value="price_desc">Highest price</SelectItem>
              <SelectItem value="name">Name (A–Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {coords ? (
          <>
            <span className="text-sm font-medium">Salons within</span>
            <Select value={String(radius)} onValueChange={(v) => setRadius(Number(v))}>
              <SelectTrigger className="w-28" aria-label="Distance">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[2, 5, 10, 25, 50].map((km) => (
                  <SelectItem key={km} value={String(km)}>
                    {km} km
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-sm text-muted-foreground">of you, nearest first</span>
            <Button variant="ghost" size="sm" onClick={() => setCoords(null)}>
              <X /> Stop using location
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={findNearMe} disabled={locating}>
            <LocateFixed /> {locating ? "Finding you…" : "Near me"}
          </Button>
        )}
      </div>

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3"
          onClick={() => navigate({ search: { sort: search.sort }, replace: true })}
        >
          <X /> Clear filters
        </Button>
      )}

      {search.sort === "masters" ? (
        <div className="mt-6">
          <TopMasters city={search.city} />
        </div>
      ) : (
      <div className="mt-6" aria-live="polite">
        {results.isLoading ? (
          <CardGridSkeleton />
        ) : results.isError ? (
          <ErrorState error={results.error} onRetry={() => results.refetch()} />
        ) : !results.data?.length ? (
          <EmptyState
            title="No salons match"
            description="Try another area, a different city or remove some filters."
            action={
              hasFilters ? (
                <Button variant="outline" onClick={() => navigate({ search: {}, replace: true })}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p className="mb-4 text-sm text-muted-foreground">
              {results.data.length} salon{results.data.length === 1 ? "" : "s"} found
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {results.data.map((s) => (
                <SalonCard
                  key={s.id}
                  salon={s}
                  distanceKm={"distance_km" in s ? (s.distance_km as number) : undefined}
                />
              ))}
            </div>
          </>
        )}
      </div>
      )}
      {coords && search.sort !== "masters" && (
        <GoogleNearby
          lat={coords.lat}
          lng={coords.lng}
          radiusKm={radius}
          hideNames={(results.data ?? []).map((x) => x.name)}
        />
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onChange: (v: string | undefined) => void;
}) {
  return (
    <div className="space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Any</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
