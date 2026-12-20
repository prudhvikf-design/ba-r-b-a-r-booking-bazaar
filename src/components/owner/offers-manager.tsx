import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { addDaysToDateString, formatINR, istDateString, paiseToRupeesInput, rupeesToPaise } from "@/lib/format";
import {
  discountKind,
  istDate,
  istDayEnd,
  istDayStart,
  offerBadge,
  offerPricePaise,
  type DiscountKind,
} from "@/lib/offers";
import { errorMessage } from "@/lib/errors";
import type { Database } from "@/integrations/supabase/types";

type Offer = Database["public"]["Tables"]["offers"]["Row"];
const ANY_SERVICE = "__all";

/** Owner's Offers section: add, edit, pause and remove discounts with validity dates. */
export function OffersManager({ salonId }: { salonId: string }) {
  const qc = useQueryClient();
  const offers = useQuery({
    queryKey: ["owner", "offers", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("offers")
        .select("*")
        .eq("salon_id", salonId)
        .order("starts_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const services = useQuery({
    queryKey: ["owner", "services", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("salon_id", salonId)
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [editing, setEditing] = useState<Offer | "new" | null>(null);
  const [deleting, setDeleting] = useState<Offer | null>(null);
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["owner", "offers", salonId] });
    qc.invalidateQueries({ queryKey: ["offers"] });
  };

  const toggle = useMutation({
    mutationFn: async (o: Offer) => {
      const { error } = await supabase
        .from("offers")
        .update({ status: o.status === "active" ? "disabled" : "active" })
        .eq("id", o.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: async (o: Offer) => {
      const { error } = await supabase.from("offers").delete().eq("id", o.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Offer removed");
      invalidate();
      setDeleting(null);
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setDeleting(null);
    },
  });

  const serviceName = (id: string | null) =>
    id ? (services.data?.find((s) => s.id === id)?.name ?? "Service") : "All services";
  const now = Date.now();

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Active offers show on your salon page and on customers' home screens.
        </p>
        <Button variant="hero" size="sm" onClick={() => setEditing("new")}>
          <Plus /> Add offer
        </Button>
      </div>
      {offers.isLoading ? (
        <ListSkeleton />
      ) : offers.isError ? (
        <ErrorState error={offers.error} onRetry={() => offers.refetch()} />
      ) : !offers.data?.length ? (
        <EmptyState
          icon={<Tag className="size-5" />}
          title="No offers yet"
          description="Add a discount or special price to attract more customers."
          action={
            <Button variant="hero" onClick={() => setEditing("new")}>
              <Plus /> Add offer
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {offers.data.map((o) => {
            const expired = new Date(o.ends_at).getTime() < now;
            const upcoming = new Date(o.starts_at).getTime() > now;
            return (
              <li key={o.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{o.title}</p>
                    <Badge variant="gold">{offerBadge(o)}</Badge>
                    {expired ? (
                      <Badge variant="muted">Expired</Badge>
                    ) : o.status !== "active" ? (
                      <Badge variant="warning">Paused</Badge>
                    ) : upcoming ? (
                      <Badge variant="muted">Starts soon</Badge>
                    ) : (
                      <Badge variant="success">Live</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {serviceName(o.service_id)} · {istDate(o.starts_at)} to {istDate(o.ends_at)}
                  </p>
                  {o.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{o.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Switch
                    checked={o.status === "active"}
                    onCheckedChange={() => toggle.mutate(o)}
                    aria-label={`${o.status === "active" ? "Pause" : "Activate"} ${o.title}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${o.title}`}
                    onClick={() => setEditing(o)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${o.title}`}
                    onClick={() => setDeleting(o)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <OfferDialog
          salonId={salonId}
          offer={editing === "new" ? null : editing}
          services={services.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            invalidate();
            setEditing(null);
          }}
        />
      )}

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this offer?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.title}" will disappear for customers. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && del.mutate(deleting)}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OfferDialog({
  salonId,
  offer,
  services,
  onClose,
  onSaved,
}: {
  salonId: string;
  offer: Offer | null;
  services: { id: string; name: string; price_paise: number }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = istDateString();
  const [title, setTitle] = useState(offer?.title ?? "");
  const [description, setDescription] = useState(offer?.description ?? "");
  const [serviceId, setServiceId] = useState(offer?.service_id ?? ANY_SERVICE);
  const [kind, setKind] = useState<DiscountKind>(offer ? discountKind(offer) : "percent");
  const [value, setValue] = useState(() => {
    if (!offer) return "";
    if (offer.discount_percent != null) return String(Number(offer.discount_percent));
    if (offer.discount_paise != null) return paiseToRupeesInput(offer.discount_paise);
    return offer.promotional_price_paise != null
      ? paiseToRupeesInput(offer.promotional_price_paise)
      : "";
  });
  const [from, setFrom] = useState(offer ? istDate(offer.starts_at) : today);
  const [to, setTo] = useState(offer ? istDate(offer.ends_at) : addDaysToDateString(today, 30));
  const [active, setActive] = useState(offer ? offer.status === "active" : true);
  const [error, setError] = useState<string | null>(null);

  const selected = services.find((s) => s.id === serviceId);

  const save = useMutation({
    mutationFn: async () => {
      const t = title.trim();
      if (t.length < 2) throw new Error("Enter an offer title");
      if (!from || !to || to < from) throw new Error("Check the offer dates");
      if (kind === "price" && serviceId === ANY_SERVICE)
        throw new Error("A special price needs one service");
      let discount_percent: number | null = null;
      let discount_paise: number | null = null;
      let promotional_price_paise: number | null = null;
      if (kind === "percent") {
        const p = Number(value);
        if (!Number.isFinite(p) || p <= 0 || p > 100) throw new Error("Enter a % between 1 and 100");
        discount_percent = Math.round(p * 100) / 100;
      } else {
        const paise = rupeesToPaise(value);
        if (paise === null || paise <= 0) throw new Error("Enter a valid amount in ₹");
        if (kind === "amount") discount_paise = paise;
        else promotional_price_paise = paise;
      }
      const row = {
        salon_id: salonId,
        service_id: serviceId === ANY_SERVICE ? null : serviceId,
        title: t,
        description: description.trim() || null,
        discount_percent,
        discount_paise,
        promotional_price_paise,
        starts_at: istDayStart(from),
        ends_at: istDayEnd(to),
        status: active ? ("active" as const) : ("disabled" as const),
      };
      const { error: err } = offer
        ? await supabase.from("offers").update(row).eq("id", offer.id)
        : await supabase.from("offers").insert(row);
      if (err) throw err;
    },
    onSuccess: () => {
      toast.success(offer ? "Offer updated" : "Offer added");
      onSaved();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const previewPaise = (() => {
    if (!selected) return null;
    const p =
      kind === "percent"
        ? { discount_percent: Number(value) || 0, discount_paise: null, promotional_price_paise: null }
        : kind === "amount"
          ? { discount_percent: null, discount_paise: rupeesToPaise(value) ?? 0, promotional_price_paise: null }
          : { discount_percent: null, discount_paise: null, promotional_price_paise: rupeesToPaise(value) };
    return offerPricePaise(p, selected.price_paise);
  })();

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{offer ? "Edit offer" : "Add offer"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="offer-title">Title</Label>
            <Input
              id="offer-title"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Weekend haircut deal"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="offer-service">Applies to</Label>
            <Select value={serviceId} onValueChange={setServiceId}>
              <SelectTrigger id="offer-service">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY_SERVICE}>All services</SelectItem>
                {services.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({formatINR(s.price_paise)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="offer-kind">Discount type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as DiscountKind)}>
                <SelectTrigger id="offer-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">% off</SelectItem>
                  <SelectItem value="amount">₹ off</SelectItem>
                  <SelectItem value="price">Special price</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="offer-value">{kind === "percent" ? "Percent" : "Amount (₹)"}</Label>
              <Input
                id="offer-value"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={kind === "percent" ? "20" : "199"}
              />
            </div>
          </div>
          {selected && previewPaise != null && (
            <p className="text-sm text-muted-foreground">
              {selected.name}: <s>{formatINR(selected.price_paise)}</s>{" "}
              <span className="font-semibold text-foreground">{formatINR(previewPaise)}</span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="offer-from">Valid from</Label>
              <Input id="offer-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="offer-to">Valid until</Label>
              <Input id="offer-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="offer-desc">Details (optional)</Label>
            <Textarea
              id="offer-desc"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Weekdays only, not valid with other offers"
            />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={active} onCheckedChange={setActive} /> Show to customers now
          </label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Save offer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
