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
      <section className="container-page py-14 sm:py-20" aria-labelledby="popular">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">What do you need today?</p>
        <h2 id="popular" className="mt-2 font-display text-4xl font-black tracking-tight sm:text-5xl">
          Popular services
        </h2>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {POPULAR.map((p) => (
            <Link
              key={p.category}
              to="/salons"
              search={{ category: p.category }}
              className="group relative flex flex-col items-start gap-4 overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card transition duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-xl"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-lg shadow-blue-500/30 transition group-hover:scale-110">
                <p.icon className="size-6" aria-hidden="true" />
              </span>
              <span className="text-base font-bold leading-tight">{p.label}</span>
              <ArrowRight
                className="absolute right-4 top-5 size-4 text-primary opacity-0 transition group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="container-page pb-16" aria-labelledby="featured">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Handpicked for you</p>
            <h2 id="featured" className="mt-2 font-display text-4xl font-black tracking-tight sm:text-5xl">
              Featured salons
            </h2>
            <p className="mt-2 text-base font-medium text-foreground/75">
              Top-rated places to get groomed this week.
            </p>
          </div>
          <Link
            to="/salons"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary hover:bg-primary/15"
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
            icon={<Sparkles className="size-5" aria-hidden="true" />}
            title="Top salons are joining soon"
            description="We're approving the best salons in your city. Own one? List it free and be featured first."
            action={
              <Button asChild variant="hero">
                <Link to="/auth" search={{ mode: "signup", as: "owner" }}>
                  List your salon free
                </Link>
              </Button>
            }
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
      <section
        className="relative isolate overflow-hidden bg-[oklch(0.16_0.05_255)] py-16 text-white sm:mx-4 sm:rounded-[2.5rem] sm:py-24"
        aria-labelledby="how"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-10 -z-10 size-80 rounded-full bg-sky-500/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-0 -z-10 size-80 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="container-page">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-sky-300">Simple as 1, 2, 3</p>
          <h2 id="how" className="mt-2 font-display text-4xl font-black tracking-tight sm:text-5xl">
            How <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">BaRbaR</span> works
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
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
                text: "Get reminders, reschedule or cancel anytime. Pay at the salon.",
              },
            ].map((s, i) => (
              <div
                key={s.title}
                className="relative rounded-3xl bg-white/[0.06] p-7 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/[0.1]"
              >
                <span
                  aria-hidden="true"
                  className="absolute right-6 top-4 font-display text-6xl font-black text-white/10"
                >
                  {i + 1}
                </span>
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-500/30">
                  <s.icon className="size-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-display text-2xl font-black">{s.title}</h3>
                <p className="mt-2 font-medium leading-relaxed text-white/80">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Owner CTA */}
      <section className="container-page py-16 sm:py-20">
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800 p-8 text-white shadow-2xl shadow-blue-700/30 sm:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 -z-10 size-72 rounded-full bg-white/15 blur-2xl" />
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div>
              <span className="grid size-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
                <Store className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-4xl font-black tracking-tight sm:text-5xl">
                Own a salon or barbershop?
              </h2>
              <p className="mt-3 max-w-xl text-lg font-medium text-white/90">
                Get new customers from your area, manage staff and bookings in one place, and see
                your daily income. Free while in preview.
              </p>
              <ul className="mt-5 flex flex-wrap gap-2 text-sm font-semibold">
                {["Free listing", "Online bookings", "Staff & revenue reports", "UPI payments"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25">
                    <BadgeCheck className="size-4" aria-hidden="true" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <Button asChild size="xl" className="shrink-0 bg-white font-bold text-blue-800 shadow-xl hover:bg-white/90">
              <Link to="/auth" search={{ mode: "signup", as: "owner" }}>
                List your salon <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
