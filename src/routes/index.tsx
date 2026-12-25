import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  IndianRupee,
  CalendarCheck,
  Scissors,
  Search,
  Sparkles,
  Store,
  Droplets,
  Palette,
  Smile,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SalonCard } from "@/components/salon-card";
import { IndiaLocationSearch } from "@/components/india-location-search";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/states";
import { featuredSalonsQuery, salonSearchQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import heroImg from "@/assets/hero-barber.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BaRbaR — Find & book salons and barbers in India" },
      {
        name: "description",
        content:
          "Search salons and barbers by city or area, compare services and prices in ₹, and book your slot instantly.",
      },
      { property: "og:title", content: "BaRbaR — Find & book salons and barbers in India" },
      {
        property: "og:description",
        content: "Search salons by city or area, compare prices in ₹ and book instantly.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const POPULAR = [
  { label: "Haircut", category: "Hair", icon: Scissors },
  { label: "Beard & shave", category: "Beard", icon: Sparkles },
  { label: "Hair colour", category: "Colour", icon: Palette },
  { label: "Hair spa & champi", category: "Spa", icon: Droplets },
  { label: "Facials & threading", category: "Skin", icon: Smile },
];

function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [location, setLocation] = useState<string>("");
  const [q, setQ] = useState("");
  const featured = useQuery(featuredSalonsQuery());
  const qc = useQueryClient();
  // Load the salon list in the background so "Find a salon" opens instantly.
  useEffect(() => {
    void qc.prefetchQuery(salonSearchQuery({}));
  }, [qc]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const locationTerm = location.trim().split(",")[0];
    navigate({
      to: "/salons",
      search: { q: [locationTerm, q.trim()].filter(Boolean).join(" ") || undefined },
    });
  };

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[oklch(0.18_0.05_255)] text-white sm:rounded-b-[2.5rem]">
        <img
          src={heroImg}
          alt="A barber giving a fade haircut in a premium barbershop"
          width={1600}
          height={1008}
          className="absolute inset-0 -z-10 size-full object-cover opacity-60"
          fetchPriority="high"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[oklch(0.16_0.05_255/0.55)] via-[oklch(0.16_0.05_255/0.75)] to-[oklch(0.14_0.05_255/0.97)]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 -z-10 size-80 rounded-full bg-sky-400/25 blur-3xl"
        />
        <div className="container-page pb-14 pt-14 sm:pb-24 sm:pt-24">
          <div className="max-w-2xl animate-rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] backdrop-blur">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
              Salons · Barbers · India
            </p>
            <h1 className="mt-5 font-display text-5xl font-black leading-[1.02] tracking-tight drop-shadow-lg sm:text-6xl lg:text-7xl">
              Look sharp.
              <br />
              <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">
                Book in seconds.
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-lg font-semibold leading-relaxed text-white/90 drop-shadow">
              Find trusted salons and barbers near you, compare prices in rupees, and grab a slot
              that fits your day.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2 text-sm font-semibold">
              {[
                { icon: BadgeCheck, label: "Verified salons" },
                { icon: Clock, label: "Book in 30 seconds" },
                { icon: IndianRupee, label: "Pay at the salon" },
              ].map((b) => (
                <li
                  key={b.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 ring-1 ring-white/20 backdrop-blur"
                >
                  <b.icon className="size-4 text-sky-300" aria-hidden="true" /> {b.label}
                </li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={onSearch}
            className="mt-8 grid max-w-3xl gap-2 rounded-2xl bg-white p-2 text-foreground shadow-2xl shadow-black/40 sm:grid-cols-[1fr_auto]"
            role="search"
            aria-label="Find a salon"
          >
            <IndiaLocationSearch value={location} onChange={setLocation} />
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Area or salon name, e.g. Indiranagar"
                className="h-12 border-0 bg-muted pl-9"
                aria-label="Area or salon name"
                maxLength={60}
              />
            </div>
            <Button type="submit" variant="hero" size="xl">
              <Search /> Search
            </Button>
          </form>

          {!user && (
            <div className="mt-6 flex flex-wrap items-center gap-4 text-sm">
              <Button asChild size="lg" className="bg-white font-bold text-[oklch(0.25_0.08_255)] hover:bg-white/90">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Create free account
                </Link>
              </Button>
              <Link
                to="/auth"
                search={{ mode: "signin" }}
                className="font-semibold text-white/85 hover:text-white"
              >
                Already a member? <span className="text-sky-300 underline-offset-4 hover:underline">Sign in</span>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Popular services */}
      <section className="container-page py-14" aria-labelledby="popular">
        <h2 id="popular" className="font-display text-3xl font-bold">
          Popular services
        </h2>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {POPULAR.map((p) => (
            <Link
              key={p.category}
              to="/salons"
              search={{ category: p.category }}
              className="group flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-primary/60"
            >
              <span className="grid size-10 place-items-center rounded-full bg-accent text-primary">
                <p.icon className="size-5" aria-hidden="true" />
              </span>
              <span className="font-semibold">{p.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="container-page py-6" aria-labelledby="featured">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 id="featured" className="font-display text-3xl font-bold">
              Featured salons
            </h2>
            <p className="mt-1 text-sm font-medium text-foreground/75">
              Top-rated places to get groomed this week.
            </p>
          </div>
          <Link
            to="/salons"
            className="hidden items-center gap-1 text-sm text-primary hover:underline sm:inline-flex"
          >
            View all <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {featured.isLoading ? (
          <CardGridSkeleton />
        ) : featured.isError ? (
          <ErrorState error={featured.error} onRetry={() => featured.refetch()} />
        ) : !featured.data?.length ? (
          <EmptyState
            title="No salons yet"
            description="Salons will appear here once they're approved."
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.data.map((s) => (
              <SalonCard key={s.id} salon={s} />
            ))}
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="mt-16 bg-paper py-16 text-paper-foreground" aria-labelledby="how">
        <div className="container-page">
          <h2 id="how" className="font-display text-3xl font-bold sm:text-4xl">
            How BaRbaR works
          </h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            {[
              {
                icon: Search,
                title: "Discover",
                text: "Search by city or area and compare services, prices and stylists.",
              },
              {
                icon: CalendarCheck,
                title: "Book a slot",
                text: "Choose a service, a stylist (or anyone free) and a time that suits you.",
              },
              {
                icon: Scissors,
                title: "Show up & shine",
                text: "Get reminders in your bookings, reschedule or cancel anytime. Pay at the salon.",
              },
            ].map((s, i) => (
              <div
                key={s.title}
                className="rounded-xl border border-paper-foreground/10 bg-paper p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-gold-gradient text-primary-foreground">
                    <s.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-display text-sm font-semibold text-paper-muted">
                    Step {i + 1}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-2xl font-bold">{s.title}</h3>
                <p className="mt-2 text-paper-muted">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Owner CTA */}
      <section className="container-page py-16">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-primary/40 bg-card-gradient p-8 sm:flex-row sm:items-center">
          <div>
            <Store className="size-8 text-primary" aria-hidden="true" />
            <h2 className="mt-3 font-display text-3xl font-bold">Own a salon or barbershop?</h2>
            <p className="mt-1 max-w-lg text-muted-foreground">
              List your salon, manage services, staff and opening hours, and accept bookings — free
              while in preview.
            </p>
          </div>
          <Button asChild variant="hero" size="xl">
            <Link to="/auth" search={{ mode: "signup", as: "owner" }}>
              List your salon
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
