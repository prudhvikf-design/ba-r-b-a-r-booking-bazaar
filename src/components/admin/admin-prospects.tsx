import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, MessageCircle, Navigation, Phone, Plus, Store, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { AddSalonDialog } from "@/components/admin/admin-manage";

type Prospect = Database["public"]["Tables"]["salon_prospects"]["Row"];
type Status = "new" | "contacted" | "invited" | "joined" | "declined";

const STATUSES: { value: Status; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "invited", label: "Invited" },
  { value: "joined", label: "Joined BaRbaR" },
  { value: "declined", label: "Not interested" },
];

const empty = { name: "", phone: "", address_line: "", area: "", city: "Tirupati", maps_url: "", notes: "" };

/** Indian mobile number in WhatsApp form (91 + 10 digits), or null for landlines / toll-free. */
function whatsappNumber(phone: string | null): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "").replace(/^0+/, "");
  const n = d.length === 12 && d.startsWith("91") ? d.slice(2) : d;
  return /^[6-9]\d{9}$/.test(n) ? `91${n}` : null;
}

function inviteText(name: string): string {
  const link = `${window.location.origin}/auth?mode=signup&as=owner`;
  return `Hi ${name}! List your salon on BaRbaR for free and get online bookings from customers nearby. Register here: ${link}`;
}

/** Salons the admin wants to invite. Admin-only; nothing here is shown to customers. */
export function AdminProspects() {
  const qc = useQueryClient();
  const [form, setForm] = useState(empty);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [adding, setAdding] = useState<Prospect | null>(null);

  const list = useQuery({
    queryKey: ["admin", "prospects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("salon_prospects")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "prospects"] });

  const create = useMutation({
    mutationFn: async () => {
      const clean = (v: string) => (v.trim() ? v.trim() : null);
      const { error } = await supabase.from("salon_prospects").insert({
        name: form.name.trim(),
        phone: clean(form.phone),
        address_line: clean(form.address_line),
        area: clean(form.area),
        city: clean(form.city),
        maps_url: clean(form.maps_url),
        notes: clean(form.notes),
        source: form.maps_url.includes("google.") ? "google_maps" : "manual",
      });
      if (error) {
        if (error.code === "23505") throw new Error("This salon is already in your invite list");
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Added to invite list");
      setForm(empty);
      setShowForm(false);
      void refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add"),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const { error } = await supabase.from("salon_prospects").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
    onError: () => toast.error("Couldn't update"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("salon_prospects").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      void refresh();
    },
    onError: () => toast.error("Couldn't remove"),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Enter the salon name");
      return;
    }
    create.mutate();
  };

  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const rows = (list.data ?? []).filter((p) => filter === "all" || p.status === filter);
  const counts = (s: Status) => (list.data ?? []).filter((p) => p.status === s).length;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black tracking-tight">Invite list</h2>
          <p className="text-sm text-muted-foreground">
            Salons you found on Google Maps or around town. Call or WhatsApp them, and add them to
            BaRbaR once the owner agrees. Customers never see this list.
          </p>
        </div>
        <Button variant="hero" onClick={() => setShowForm((v) => !v)}>
          <Plus /> Add salon to invite
        </Button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
          <Field id="p-name" label="Salon name *" value={form.name} onChange={set("name")} />
          <Field id="p-phone" label="Phone" type="tel" value={form.phone} onChange={set("phone")} placeholder="98765 43210" />
          <div className="sm:col-span-2">
            <Field id="p-address" label="Address" value={form.address_line} onChange={set("address_line")} />
          </div>
          <Field id="p-area" label="Area" value={form.area} onChange={set("area")} placeholder="Mangalam" />
          <Field id="p-city" label="City" value={form.city} onChange={set("city")} />
          <div className="sm:col-span-2">
            <Field
              id="p-maps"
              label="Google Maps link (optional)"
              value={form.maps_url}
              onChange={set("maps_url")}
              placeholder="Paste the Share link from Google Maps"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="p-notes">Notes</Label>
            <Textarea id="p-notes" rows={2} value={form.notes} onChange={set("notes")} placeholder="Owner name, best time to call…" />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          All ({list.data?.length ?? 0})
        </FilterChip>
        {STATUSES.map((s) => (
          <FilterChip key={s.value} active={filter === s.value} onClick={() => setFilter(s.value)}>
            {s.label} ({counts(s.value)})
          </FilterChip>
        ))}
      </div>

      {list.isLoading ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !rows.length ? (
        <EmptyState
          icon={<Store className="size-5" aria-hidden="true" />}
          title="No salons here yet"
          description="Tap “Add salon to invite” and type in a salon you want on BaRbaR."
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {rows.map((p) => {
            const wa = whatsappNumber(p.phone);
            return (
              <li key={p.id} className="rounded-2xl border border-border bg-card p-4 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{p.name}</p>
                    {(p.address_line || p.city) && (
                      <p className="mt-0.5 flex gap-1 text-sm text-muted-foreground">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        {p.address_line ?? [p.area, p.city].filter(Boolean).join(", ")}
                      </p>
                    )}
                    {p.phone && <p className="mt-0.5 text-sm">{p.phone}</p>}
                  </div>
                  <Select value={p.status} onValueChange={(v) => setStatus.mutate({ id: p.id, status: v as Status })}>
                    <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Status of ${p.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {p.notes && <p className="mt-2 rounded-lg bg-muted/60 p-2 text-xs text-muted-foreground">{p.notes}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.phone && (
                    <Button asChild size="sm" variant="outline">
                      <a href={`tel:${p.phone.replace(/\s/g, "")}`}>
                        <Phone /> Call
                      </a>
                    </Button>
                  )}
                  {wa && (
                    <Button asChild size="sm" variant="goldOutline">
                      <a
                        href={`https://wa.me/${wa}?text=${encodeURIComponent(inviteText(p.name))}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => p.status === "new" && setStatus.mutate({ id: p.id, status: "invited" })}
                      >
                        <MessageCircle /> WhatsApp invite
                      </a>
                    </Button>
                  )}
                  {p.maps_url && (
                    <Button asChild size="sm" variant="outline">
                      <a href={p.maps_url} target="_blank" rel="noreferrer">
                        <Navigation /> Map
                      </a>
                    </Button>
                  )}
                  <Button size="sm" variant="hero" onClick={() => setAdding(p)}>
                    <UserPlus /> Add to BaRbaR
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => {
                      if (window.confirm(`Remove ${p.name} from the invite list?`)) remove.mutate(p.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AddSalonDialog
        open={!!adding}
        onOpenChange={(o) => {
          if (!o) {
            if (adding) setStatus.mutate({ id: adding.id, status: "joined" });
            setAdding(null);
          }
        }}
        prefill={
          adding
            ? {
                name: adding.name,
                city: adding.city ?? "",
                area: adding.area ?? "",
                addressLine: adding.address_line ?? "",
                phone: adding.phone ?? "",
              }
            : undefined
        }
      />
    </section>
  );
}

function Field({
  id,
  label,
  ...rest
}: { id: string; label: string } & ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...rest} />
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-medium ${
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"
      }`}
    >
      {children}
    </button>
  );
}
