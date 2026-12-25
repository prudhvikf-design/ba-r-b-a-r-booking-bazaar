import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { PAYMENT_CHOICES, NOTES_MAX, type PaymentChoice } from "@/lib/booking-notes";
import { Skeleton } from "@/components/ui/skeleton";
import { DemoBadge, DemoNotice } from "@/components/status-badge";
import { EmptyState, ErrorState } from "@/components/states";
import { SlotPicker } from "@/components/booking/slot-picker";
import { salonBySlugQuery } from "@/lib/queries";
import {
  formatDuration,
  formatINR,
  formatLongDate,
  formatTime,
  initials,
  istDateString,
  addDaysToDateString,
  weekdayOfDateString,
} from "@/lib/format";
import { errorMessage } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/book/$slug")({
  validateSearch: (s: Record<string, unknown>): { serviceId?: string | undefined } => ({
    serviceId: typeof s["serviceId"] === "string" ? s["serviceId"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Book an appointment — BaRbaR" },
      {
        name: "description",
        content: "Pick a service, stylist and time slot to book your salon appointment.",
      },
      { property: "og:title", content: "Book an appointment — BaRbaR" },
      {
        property: "og:description",
        content: "Pick a service, stylist and time slot to book your salon appointment.",
      },
    ],
  }),
  component: BookPage,
});

function BookPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: salon, isLoading, isError, error, refetch } = useQuery(salonBySlugQuery(slug));

  const [serviceId, setServiceId] = useState<string | undefined>(search.serviceId);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(istDateString());
  const [slot, setSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<PaymentChoice>("pay_at_salon");
  const [finishBy, setFinishBy] = useState("");
  const notesBudget = NOTES_MAX;

  // Skip to the first open day if today is closed.
  useEffect(() => {
    if (!salon) return;
    const closed = new Set(salon.salon_hours.filter((h) => h.is_closed).map((h) => h.weekday));
    let d = istDateString();
    for (let i = 0; i < 7 && closed.has(weekdayOfDateString(d)); i++) d = addDaysToDateString(d, 1);
    setDate(d);
  }, [salon]);

  const services = useMemo(() => salon?.services.filter((s) => s.is_active) ?? [], [salon]);
  const staff = useMemo(() => salon?.staff.filter((s) => s.is_active) ?? [], [salon]);
  const service = services.find((s) => s.id === serviceId);
  const stylist = staff.find((s) => s.id === staffId);
  const offer = useQuery({
    queryKey: ["best-offer", salon?.id, service?.id],
    enabled: !!salon && !!service,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("best_offer_price", {
        _salon_id: salon!.id,
        _service_id: service!.id,
        _price: service!.price_paise,
        _at: new Date().toISOString(),
      });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  const payable =
    service && offer.data && offer.data.final_price < service.price_paise
      ? offer.data.final_price
      : (service?.price_paise ?? null);

  const book = useMutation({
    mutationFn: async () => {
      const { data, error: err } = await supabase.rpc("create_booking", {
        _salon_id: salon!.id,
        _service_id: serviceId!,
        _staff_id: staffId as string,
        _start_at: slot!,
        _payment_method: payment,
        ...(notes.trim() ? { _notes: notes.trim() } : {}),
        ...(/^\d{2}:\d{2}$/.test(finishBy) ? { _finish_by: finishBy } : {}),
      });
      if (err) throw err;
      return data as string;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["slots"] });
      navigate({ to: "/bookings/$id", params: { id }, search: { created: true } });
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      qc.invalidateQueries({ queryKey: ["slots"] });
      setSlot(null);
    },
  });

  if (isLoading)
    return (
      <div className="container-page py-8">
        <Skeleton className="h-96 w-full" />
      </div>
    );
  if (isError)
    return (
      <div className="container-page py-8">
        <ErrorState error={error} onRetry={() => refetch()} />
      </div>
    );
  if (!salon || salon.status !== "active") {
    return (
      <div className="container-page py-10">
        <EmptyState
          title="Booking unavailable"
          description="This salon isn't accepting bookings right now."
          action={
            <Button asChild variant="outline">
              <Link to="/salons">Browse salons</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const canBook = !salon.is_demo && !!service && !!slot && notes.length <= notesBudget;

  return (
    <div className="container-page py-6 pb-32 lg:pb-10">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/salons/$slug" params={{ slug }}>
          <ArrowLeft /> {salon.name}
        </Link>
      </Button>
      <div className="relative isolate mt-2 flex flex-wrap items-center gap-2 overflow-hidden rounded-3xl bg-[oklch(0.16_0.05_255)] px-6 py-7 text-white shadow-xl sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 -z-10 size-56 rounded-full bg-sky-500/30 blur-3xl" />
        <h1 className="font-display text-3xl font-black tracking-tight sm:text-4xl">
          Book at <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">{salon.name}</span>
        </h1>
        {salon.is_demo && <DemoBadge />}
      </div>
      {salon.is_demo && <DemoNotice className="mt-4 max-w-2xl" />}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-8">
          <Step n={1} title="Choose a service" done={!!service}>
            <div className="grid gap-2" role="radiogroup" aria-label="Services">
              {services.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={serviceId === s.id}
                  onClick={() => {
                    setServiceId(s.id);
                    setSlot(null);
                  }}
                  className={`flex items-center justify-between gap-4 rounded-xl border p-4 text-left transition ${
                    serviceId === s.id
                      ? "border-primary bg-accent"
                      : "border-border bg-card hover:border-primary/50"
                  }`}
                >
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {s.category} · {formatDuration(s.duration_min)}
                    </p>
                  </div>
                  <span className="font-semibold">{formatINR(s.price_paise)}</span>
                </button>
              ))}
            </div>
          </Step>

          <Step n={2} title="Choose a stylist" subtitle="Optional" done={!!service}>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Stylists">
              <StylistOption
                selected={staffId === null}
                onClick={() => {
                  setStaffId(null);
                  setSlot(null);
                }}
                name="Any available stylist"
                sub="Fastest availability"
                icon={<Users className="size-5" />}
              />
              {staff.map((st) => (
                <StylistOption
                  key={st.id}
                  selected={staffId === st.id}
                  onClick={() => {
                    setStaffId(st.id);
                    setSlot(null);
                  }}
                  name={st.name}
                  sub={[
                    st.title ?? "Stylist",
                    st.years_experience != null ? `${st.years_experience} yrs exp` : null,
                    st.specialties.length ? st.specialties.slice(0, 2).join(", ") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  icon={
                    st.avatar_url ? (
                      <img
                        src={st.avatar_url}
                        alt=""
                        className="size-10 rounded-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span className="font-display font-bold">{initials(st.name)}</span>
                    )
                  }
                />
              ))}
            </div>
          </Step>

          <Step n={3} title="Pick a date & time" subtitle="Times shown in IST" done={!!slot}>
            <SlotPicker
              salonId={salon.id}
              serviceId={serviceId}
              staffId={staffId}
              hours={salon.salon_hours}
              date={date}
              onDateChange={setDate}
              value={slot}
              onChange={setSlot}
            />
          </Step>

          <Step n={4} title="Payment method" done={!!payment}>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Payment method">
              {PAYMENT_CHOICES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={payment === p.value}
                  onClick={() => setPayment(p.value)}
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    payment === p.value
                      ? "border-primary bg-accent font-medium"
                      : "border-border bg-card hover:border-primary/50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <span className="rounded-full border border-dashed border-border px-4 py-2 text-sm text-muted-foreground">
                Online payment — coming soon
              </span>
            </div>
          </Step>

          <Step n={5} title="Your instructions" subtitle="Optional" done={false}>
            <div className="space-y-3">
              <div className="max-w-xs space-y-1">
                <Label htmlFor="finish-by">Need it finished by</Label>
                <Input
                  id="finish-by"
                  type="time"
                  value={finishBy}
                  onChange={(e) => setFinishBy(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="notes">Preferences and special instructions</Label>
                <Textarea
                  id="notes"
                  className="mt-1"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={notesBudget}
                  placeholder="e.g. Short on the sides, keep length on top. Sensitive skin."
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {notes.length}/{notesBudget}
                </p>
              </div>
            </div>
          </Step>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border border-primary/40 bg-card-gradient p-5 shadow-card">
            <h2 className="font-display text-xl font-bold">Your booking</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <Row
                label="Service"
                value={service ? `${service.name} (${formatDuration(service.duration_min)})` : "—"}
              />
              <Row label="Stylist" value={stylist ? stylist.name : "Any available"} />
              <Row
                label="Payment"
                value={PAYMENT_CHOICES.find((p) => p.value === payment)?.label ?? "Pay at salon"}
              />
              <Row
                label="When"
                value={slot ? `${formatLongDate(slot)}, ${formatTime(slot)}` : "—"}
              />
              <div className="gold-rule my-2" />
              <Row
                label={payable != null && service && payable < service.price_paise ? "Total (offer applied)" : "Total"}
                value={payable != null ? formatINR(payable) : "—"}
                strong
              />
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              No payment needed now. You pay at the salon by your chosen method. The salon will
              confirm your request.
            </p>
            <Button
              variant="hero"
              size="xl"
              className="mt-5 hidden w-full lg:inline-flex"
              disabled={!canBook || book.isPending}
              onClick={() => book.mutate()}
            >
              {salon.is_demo
                ? "Demo — booking disabled"
                : book.isPending
                  ? "Booking…"
                  : "Confirm booking"}
            </Button>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold">
              {payable != null ? formatINR(payable) : "Choose a service"}
            </p>
            <p className="truncate text-muted-foreground">
              {slot ? `${formatLongDate(slot)}, ${formatTime(slot)}` : "Pick a time"}
            </p>
          </div>
          <Button
            variant="hero"
            size="lg"
            disabled={!canBook || book.isPending}
            onClick={() => book.mutate()}
          >
            {salon.is_demo ? "Demo only" : book.isPending ? "Booking…" : "Confirm"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  subtitle,
  done,
  children,
}: {
  n: number;
  title: string;
  subtitle?: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`step-${n}`}>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`grid size-7 place-items-center rounded-full text-sm font-bold ${done ? "bg-primary text-primary-foreground" : "border border-primary/60 text-primary"}`}
        >
          {done ? <Check className="size-4" aria-hidden="true" /> : n}
        </span>
        <h2 id={`step-${n}`} className="font-display text-xl font-bold">
          {title}
        </h2>
        {subtitle && <span className="text-sm text-muted-foreground">{subtitle}</span>}
      </div>
      {children}
    </section>
  );
}

function StylistOption({
  selected,
  onClick,
  name,
  sub,
  icon,
}: {
  selected: boolean;
  onClick: () => void;
  name: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${selected ? "border-primary bg-accent" : "border-border bg-card hover:border-primary/50"}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-gradient text-primary-foreground">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        <span className="block truncate text-sm text-muted-foreground">{sub}</span>
      </span>
    </button>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-right ${strong ? "text-lg font-bold text-primary" : "font-medium"}`}>
        {value}
      </dd>
    </div>
  );
}
