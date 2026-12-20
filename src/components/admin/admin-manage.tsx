import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { SalonProfileForm } from "@/components/owner/salon-profile-form";
import { ServicesManager } from "@/components/owner/services-manager";
import { StaffManager } from "@/components/owner/staff-manager";
import { HoursEditor } from "@/components/owner/hours-editor";
import {
  adminCreateSalon,
  adminDeleteCustomer,
  adminSetCustomerSuspended,
  adminUpdateCustomer,
} from "@/lib/admin-manage.functions";
import { categoryCounts, cleanCategory } from "@/lib/admin-manage";
import { CITIES, type Salon } from "@/lib/types";
import { errorMessage } from "@/lib/errors";

/** Full editor for one salon (profile, services, barbers, hours), opened from the admin list. */
export function SalonManageSheet({ salon, onClose }: { salon: Salon | null; onClose: () => void }) {
  const qc = useQueryClient();
  return (
    <Sheet
      open={!!salon}
      onOpenChange={(open) => {
        if (!open) {
          qc.invalidateQueries({ queryKey: ["admin"] });
          onClose();
        }
      }}
    >
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
        {salon && (
          <>
            <SheetHeader>
              <SheetTitle>{salon.name}</SheetTitle>
              <SheetDescription>
                Edit details, services, barbers and opening hours for this salon.
              </SheetDescription>
            </SheetHeader>
            <Tabs defaultValue="profile" className="mt-4">
              <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1">
                <TabsTrigger value="profile">Details</TabsTrigger>
                <TabsTrigger value="services">Services</TabsTrigger>
                <TabsTrigger value="staff">Barbers</TabsTrigger>
                <TabsTrigger value="hours">Hours</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">
                <SalonProfileForm salon={salon} />
              </TabsContent>
              <TabsContent value="services">
                <ServicesManager salonId={salon.id} />
              </TabsContent>
              <TabsContent value="staff">
                <StaffManager salonId={salon.id} />
              </TabsContent>
              <TabsContent value="hours">
                <HoursEditor salonId={salon.id} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

type OwnerOption = { id: string; label: string };

export function AddSalonDialog({
  open,
  onOpenChange,
  prefill,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Details typed in from a salon the admin has spoken to (e.g. from a Google result). */
  prefill?:
    | { name: string; city: string; area: string; addressLine: string; phone: string }
    | undefined;
}) {
  const qc = useQueryClient();
  const empty = {
    name: "",
    city: "",
    area: "",
    addressLine: "",
    phone: "",
    ownerId: "none",
    activate: false,
  };
  const [form, setForm] = useState(empty);
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    if (open && prefill) {
      setForm({ ...empty, ...prefill });
      setAgreed(false);
    }
  }, [open, prefill?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const owners = useQuery({
    queryKey: ["admin", "customers"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_customers");
      if (error) throw error;
      return data ?? [];
    },
    select: (rows): OwnerOption[] =>
      rows
        .filter((c) => c.account_status === "active")
        .map((c) => ({
          id: c.id,
          label: [c.full_name, c.email || c.phone].filter(Boolean).join(" · ") || "Customer",
        })),
  });
  const m = useMutation({
    mutationFn: () =>
      adminCreateSalon({
        data: {
          name: form.name,
          city: form.city,
          area: form.area,
          addressLine: form.addressLine,
          phone: form.phone,
          ownerId: form.ownerId === "none" ? null : form.ownerId,
          activate: form.activate,
        },
      }),
    onSuccess: () => {
      toast.success("Salon added. Use Manage to add services, barbers and photos.");
      qc.invalidateQueries({ queryKey: ["admin"] });
      setForm(empty);
      onOpenChange(false);
    },
    onError: (e) => toast.error(friendlyZod(e)),
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (prefill && !agreed) {
      toast.error("Confirm the owner agreed to be listed on BaRbaR");
      return;
    }
    m.mutate();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a salon</DialogTitle>
          <DialogDescription>
            Starts with standard hours (10am–8pm, Sunday till 6pm). Add services and barbers after.
          </DialogDescription>
        </DialogHeader>
        <form id="add-salon" onSubmit={submit} className="space-y-3">
          {prefill && (
            <label className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              I spoke to the owner and they agreed to list this salon on BaRbaR. Check the details
              below with them; nothing from Google is saved automatically.
            </label>
          )}
          <LabeledInput
            id="as-name"
            label="Salon name *"
            value={form.name}
            onChange={set("name")}
          />
          <LabeledInput
            id="as-phone"
            label="Mobile number *"
            type="tel"
            value={form.phone}
            onChange={set("phone")}
            placeholder="+91 98765 43210"
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="as-city">City *</Label>
              <Input id="as-city" list="as-cities" value={form.city} onChange={set("city")} />
              <datalist id="as-cities">
                {CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <LabeledInput id="as-area" label="Area *" value={form.area} onChange={set("area")} />
          </div>
          <LabeledInput
            id="as-address"
            label="Street address *"
            value={form.addressLine}
            onChange={set("addressLine")}
          />
          <div className="space-y-1.5">
            <Label>Owner</Label>
            <Select value={form.ownerId} onValueChange={(v) => setForm({ ...form, ownerId: v })}>
              <SelectTrigger aria-label="Owner">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No owner yet (admin manages it)</SelectItem>
                {(owners.data ?? []).map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              The owner must have an account. They get salon-owner access automatically.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={form.activate}
              onCheckedChange={(v) => setForm({ ...form, activate: v === true })}
            />
            Make it live now (otherwise it waits for approval)
          </label>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="add-salon" variant="hero" disabled={m.isPending}>
            {m.isPending ? "Adding…" : "Add salon"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Edit, suspend or delete one customer account. */
export function CustomerAdminActions({
  customer,
  isSelf,
  isAdmin,
}: {
  customer: { id: string; full_name: string; phone: string | null; account_status: string };
  isSelf: boolean;
  isAdmin: boolean;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"suspend" | "delete" | null>(null);
  const [form, setForm] = useState({ fullName: customer.full_name, phone: customer.phone ?? "" });
  const done = (message: string) => {
    toast.success(message);
    qc.invalidateQueries({ queryKey: ["admin"] });
  };
  const save = useMutation({
    mutationFn: () => adminUpdateCustomer({ data: { id: customer.id, ...form } }),
    onSuccess: () => {
      done("Customer updated");
      setEditing(false);
    },
    onError: (e) => toast.error(friendlyZod(e)),
  });
  const suspended = customer.account_status === "suspended";
  const act = useMutation({
    mutationFn: (kind: "suspend" | "delete") =>
      kind === "delete"
        ? adminDeleteCustomer({ data: { id: customer.id } })
        : adminSetCustomerSuspended({ data: { id: customer.id, suspended: !suspended } }),
    onSuccess: (_, kind) =>
      done(
        kind === "delete"
          ? "Customer deleted"
          : suspended
            ? "Customer restored"
            : "Customer suspended",
      ),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setConfirm(null),
  });
  const locked = isSelf || isAdmin;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setForm({ fullName: customer.full_name, phone: customer.phone ?? "" });
          setEditing(true);
        }}
      >
        <Pencil className="size-3.5" /> Edit
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={locked || act.isPending}
        title={locked ? "Admins can't be suspended here" : undefined}
        onClick={() => setConfirm("suspend")}
      >
        {suspended ? "Restore" : "Suspend"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="text-destructive"
        disabled={locked || act.isPending}
        title={locked ? "Admins can't be deleted here" : undefined}
        onClick={() => setConfirm("delete")}
      >
        <Trash2 className="size-3.5" /> Delete
      </Button>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
          </DialogHeader>
          <form
            id={`edit-${customer.id}`}
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
            className="space-y-3"
          >
            <LabeledInput
              id={`cn-${customer.id}`}
              label="Full name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
            <LabeledInput
              id={`cp-${customer.id}`}
              label="Mobile number"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={`edit-${customer.id}`}
              variant="hero"
              disabled={save.isPending}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "delete"
                ? `Delete ${customer.full_name || "this customer"}?`
                : suspended
                  ? `Restore ${customer.full_name || "this customer"}?`
                  : `Suspend ${customer.full_name || "this customer"}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "This permanently removes their account and their booking history. It can't be undone."
                : suspended
                  ? "They will be able to sign in and book again."
                  : "They won't be able to sign in until you restore them. Their bookings stay."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirm === "delete" ? "bg-destructive text-destructive-foreground" : ""}
              onClick={(e) => {
                e.preventDefault();
                if (confirm) act.mutate(confirm);
              }}
            >
              {confirm === "delete" ? "Delete for good" : suspended ? "Restore" : "Suspend"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Categories used by services across all salons: rename or merge in one place. */
export function AdminCategories() {
  const qc = useQueryClient();
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const q = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("category").limit(5000);
      if (error) throw error;
      return categoryCounts(data ?? []);
    },
  });
  const m = useMutation({
    mutationFn: async ({ from, to }: { from: string; to: string }) => {
      const clean = cleanCategory(to);
      if (!clean) throw new Error("A category needs 2 to 40 characters");
      const { error } = await supabase
        .from("services")
        .update({ category: clean })
        .eq("category", from);
      if (error) throw error;
      return clean;
    },
    onSuccess: (clean, { from }) => {
      toast.success(`“${from}” is now “${clean}”`);
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["salon"] });
      setRenaming(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (q.isLoading) return <ListSkeleton rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data ?? [];
  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">
        Salons pick a category for each service, or type a new one. Rename a category here to change
        it everywhere; rename it to an existing name to merge the two.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No categories yet" description="They appear once salons add services." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((c) => (
            <li key={c.name} className="flex items-center gap-3 p-3">
              <p className="flex-1 font-medium">
                {c.name}{" "}
                <Badge variant="muted" className="ml-1">
                  {c.count} {c.count === 1 ? "service" : "services"}
                </Badge>
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRenaming({ from: c.name, to: c.name })}
              >
                <Pencil className="size-3.5" /> Rename
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename “{renaming?.from}”</DialogTitle>
            <DialogDescription>
              Every service in this category moves to the new name.
            </DialogDescription>
          </DialogHeader>
          <form
            id="rename-cat"
            onSubmit={(e) => {
              e.preventDefault();
              if (renaming) m.mutate(renaming);
            }}
          >
            <Input
              aria-label="New category name"
              list="cat-names"
              value={renaming?.to ?? ""}
              onChange={(e) => renaming && setRenaming({ ...renaming, to: e.target.value })}
            />
            <datalist id="cat-names">
              {rows.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              Cancel
            </Button>
            <Button type="submit" form="rename-cat" variant="hero" disabled={m.isPending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function AddButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button size="sm" variant="hero" onClick={onClick}>
      <Plus className="size-4" /> {children}
    </Button>
  );
}

function LabeledInput({
  id,
  label,
  ...props
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
    </div>
  );
}

/** Server validation errors arrive as zod JSON; show the first message only. */
function friendlyZod(e: unknown): string {
  const msg = errorMessage(e);
  try {
    const parsed = JSON.parse(msg) as { message?: string; path?: string[] }[];
    if (Array.isArray(parsed) && parsed[0]?.message) {
      return parsed[0].message;
    }
  } catch {
    // not JSON
  }
  return msg;
}
