import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, CheckCircle2, LocateFixed, Heart, Repeat, Search, Store, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SalonCard } from "@/components/salon-card";
import { BookingRow } from "@/components/booking/booking-row";
import { CardGridSkeleton, EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { useAuth } from "@/lib/auth";
import { customerStats, timeUntil } from "@/lib/customer-stats";
import { formatINR } from "@/lib/format";
import { currentPosition, matchCity, placeNamesAt } from "@/lib/nearby";
import { citiesQuery, featuredSalonsQuery, myBookingsQuery, myProfileQuery, salonSearchQuery } from "@/lib/queries";
import { PhoneGate } from "@/components/phone-gate";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Your home — BaRbaR" },
      { name: "description", content: "Your upcoming appointments and salons picked for you." },
      { property: "og:title", content: "Your home — BaRbaR" },
      { property: "og:description", content: "Your upcoming appointments and salons picked for you." },
    ],
  }),
  component: () => (
    <PhoneGate>
      <HomePage />
    </PhoneGate>
  ),
});

function HomePage() {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const uid = user?.id ?? "";
  const profile = useQuery({ ...myProfileQuery(uid), enabled: !!user });
  const bookings = useQuery({ ...myBookingsQuery(uid), enabled: !!user });
  const [near, setNear] = useState<{ city: string; area?: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const cities = useQuery(citiesQuery());
  const city = near?.city ?? profile.data?.city ?? undefined;

  const findNearby = async () => {
    setLocating(true);
    try {
      const { lat, lon } = await currentPosition();
      const place = await placeNamesAt(lat, lon);
      const all = cities.data ?? (await cities.refetch()).data ?? [];
      const match = matchCity(place.names, all);
      if (!match) {
        toast.info(`No BaRbaR salons in ${place.names[0] ?? "your area"} yet. Showing top-rated salons instead.`);
        return;
      }
      setNear({ city: match, ...(place.area ? { area: place.area } : {}) });
      toast.success(`Showing salons in ${match}${place.area ? ` near ${place.area}` : ""}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not find your location.");
    } finally {
      setLocating(false);
    }
  };
  const byCity = useQuery({ ...salonSearchQuery({ city: city ?? "" }), enabled: !!city });
  const featured = useQuery({ ...featuredSalonsQuery(), enabled: !city });
  const nearby = city ? byCity : featured;
  const nearbySalons = [...(nearby.data ?? [])].sort((a, b) => {
    if (!near?.area) return 0;
    const t = near.area.toLowerCase();
    return Number(b.area.toLowerCase().includes(t)) - Number(a.area.toLowerCase().includes(t));
  });

  const now = Date.now();
  const upcoming = (bookings.data ?? [])
    .filter((b) => ["pending", "confirmed"].includes(b.status) && new Date(b.end_at).getTime() > now)
    .sort((a, b) => a.start_at.localeCompare(b.start_at))
    .slice(0, 3);

  const stats = customerStats(bookings.data ?? [], now);
  const next = upcoming[0];

  const firstName = (profile.data?.full_name || "").split(" ")[0];

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    navigate({ to: "/salons", search: { q: q.trim() || undefined, city } });
  };

  return (
    <div className="container-page py-8">
      <h1 className="font-display text-4xl font-bold">
        {firstName ? <>Namaste, <span className="text-gold-gradient">{firstName}</span></> : "Welcome to BaRbaR"}
      </h1>
      <p className="mt-1 text-muted-foreground">
        {next ? (
          <>
            Your next visit is <span className="font-semibold text-foreground">{timeUntil(next.start_at, now)}</span> at{" "}
            {next.salons?.name ?? "the salon"}.
          </>
        ) : (
          "Ready for a fresh look?"
        )}
      </p>

      {bookings.data && (
        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Your activity">
          <StatTile icon={<CalendarDays className="size-4" />} label="Upcoming" value={String(stats.upcoming)} />
          <StatTile icon={<CheckCircle2 className="size-4" />} label="Completed visits" value={String(stats.completed)} />
          <StatTile icon={<Wallet className="size-4" />} label="Spent at salons" value={formatINR(stats.spentPaise)} />
          <StatTile icon={<Heart className="size-4" />} label="Favourite salon" value={stats.favourite?.name ?? "Not yet"} small />
        </dl>
      )}

      <form onSubmit={onSearch} role="search" className="mt-6 flex max-w-xl gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} className="h-11 pl-9" placeholder="Search salons or areas" aria-label="Search salons" maxLength={60} />
        </div>
        <Button variant="hero" size="lg" type="submit">Search</Button>
      </form>

      {hasRole("salon_owner") && (
        <div className="mt-6">
          <Button asChild variant="goldOutline"><Link to="/owner"><Store /> Salon dashboard</Link></Button>
        </div>
      )}

      <section className="mt-10" aria-labelledby="upcoming">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="upcoming" className="font-display text-2xl font-bold">Upcoming appointments</h2>
          <Link to="/bookings" className="text-sm text-primary hover:underline">See all</Link>
        </div>
        {bookings.isLoading ? (
          <ListSkeleton rows={2} />
        ) : bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
        ) : upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="size-5" />}
            title="Nothing booked yet"
            description="Pick a salon below and reserve your slot in under a minute."
          />
        ) : (
          <ul className="space-y-3">{upcoming.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
        )}
      </section>

      {stats.recentSalons.length > 0 && (
        <section className="mt-12" aria-labelledby="book-again">
          <h2 id="book-again" className="mb-4 font-display text-2xl font-bold">Book again</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats.recentSalons.slice(0, 3).map((r) => (
              <li key={r.id}>
                <Link
                  to="/salons/$slug"
                  params={{ slug: r.slug }}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-primary/50"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                    <Repeat className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{r.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {r.lastService} · {r.visits} visit{r.visits === 1 ? "" : "s"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12" aria-labelledby="nearby">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="nearby" className="font-display text-2xl font-bold">
            {near ? `Salons near you in ${near.city}` : city ? `Salons in ${city}` : "Top-rated salons"}
          </h2>
          <div className="flex items-center gap-3">
            <Button variant="goldOutline" size="sm" onClick={() => void findNearby()} disabled={locating}>
              <LocateFixed /> {locating ? "Finding…" : "Near me"}
            </Button>
            {!city && (
              <Link to="/profile" className="text-sm text-primary hover:underline">Set your city</Link>
            )}
          </div>
        </div>
        {nearby.isLoading ? (
          <CardGridSkeleton count={3} />
        ) : nearby.isError ? (
          <ErrorState error={nearby.error} onRetry={() => nearby.refetch()} />
        ) : !nearby.data?.length ? (
          <EmptyState
            title={`No salons in ${city ?? "your area"} yet`}
            description="We're growing fast. Try exploring other cities."
            action={<Button asChild variant="outline"><Link to="/salons">Explore all salons</Link></Button>}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {nearbySalons.slice(0, 9).map((s) => <SalonCard key={s.id} salon={s} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function StatTile({ icon, label, value, small }: { icon: React.ReactNode; label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <dt className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
        <span className="text-primary" aria-hidden="true">{icon}</span> {label}
      </dt>
      <dd className={`mt-1 truncate font-display font-bold ${small ? "text-lg" : "text-2xl"}`}>{value}</dd>
    </div>
  );
}
