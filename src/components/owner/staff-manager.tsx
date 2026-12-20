import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import { WEEKDAYS, initials, istDateString } from "@/lib/format";
import type { Staff } from "@/lib/types";
import { errorMessage } from "@/lib/errors";
import { normalizeIndianPhone } from "@/lib/customer-auth";
import { uploadMedia } from "@/lib/upload";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  title: z.string().trim().max(80),
  years: z.string().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 60), "0–60 years"),
  specialties: z.string().max(300),
  bio: z.string().trim().max(500),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeIndianPhone(v) !== null, "Enter a valid Indian mobile number")
    .transform((v) => (v === "" ? "" : normalizeIndianPhone(v)!)),
});

export function StaffManager({ salonId }: { salonId: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["owner", "staff", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff")
        .select("*")
        .eq("salon_id", salonId)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const links = useQuery({
    queryKey: ["owner", "staff-services", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff_services")
        .select("staff_id, service_id, services!inner(salon_id)")
        .eq("services.salon_id", salonId);
      if (error) throw error;
      return (data ?? []).map((l) => ({ staff_id: l.staff_id, service_id: l.service_id }));
    },
  });
  const assigned = new Map<string, number>();
  for (const l of links.data ?? []) assigned.set(l.staff_id, (assigned.get(l.staff_id) ?? 0) + 1);
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [deleting, setDeleting] = useState<Staff | null>(null);
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["owner", "staff", salonId] });
    qc.invalidateQueries({ queryKey: ["owner", "staff-services", salonId] });
    qc.invalidateQueries({ queryKey: ["salon"] });
  };
  const toggle = useMutation({
    mutationFn: async (s: Staff) => {
      const { error } = await supabase
        .from("staff")
        .update({ is_active: !s.is_active })
        .eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: async (s: Staff) => {
      const { error } = await supabase.from("staff").delete().eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Team member removed");
      invalidate();
      setDeleting(null);
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setDeleting(null);
    },
  });

  const active = q.data?.filter((s) => s.is_active).length ?? 0;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Bookings are assigned to active team members. At least one is needed to accept bookings.
        </p>
        <Button variant="hero" size="sm" onClick={() => setEditing("new")}>
          <Plus /> Add member
        </Button>
      </div>
      {q.data && active === 0 && q.data.length > 0 && (
        <p className="mb-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          No active team members — customers can't book until you activate one.
        </p>
      )}
      {q.isLoading ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState
          title="No team members yet"
          description="Add your barbers and stylists so customers can book."
          action={
            <Button variant="hero" onClick={() => setEditing("new")}>
              <Plus /> Add member
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {q.data.map((s) => (
            <li
              key={s.id}
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-4"
            >
              {s.avatar_url ? (
                <img
                  src={s.avatar_url}
                  alt=""
                  className="size-11 shrink-0 rounded-full object-cover"
                  loading="lazy"
                />
              ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-gradient font-display font-bold text-primary-foreground">
                  {initials(s.name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{s.name}</p>
                  {!s.is_active && <Badge variant="warning">Inactive</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {s.title ?? "Stylist"}
                  {s.years_experience != null ? ` · ${s.years_experience} yrs` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  Employee ID {s.staff_code ?? s.id.slice(0, 8).toUpperCase()}
                  {s.phone ? ` · ${s.phone}` : ""}
                  {` · ${assigned.get(s.id) ?? 0} services`}
                  {s.portfolio_urls.length ? ` · ${s.portfolio_urls.length} portfolio photos` : ""}
                </p>
                <div className="mt-2 flex items-center gap-1">
                  <Switch
                    checked={s.is_active}
                    onCheckedChange={() => toggle.mutate(s)}
                    aria-label={`${s.is_active ? "Deactivate" : "Activate"} ${s.name}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(s)}
                    aria-label={`Edit ${s.name}`}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(s)}
                    aria-label={`Remove ${s.name}`}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <StaffDialog
          salonId={salonId}
          staff={editing === "new" ? null : editing}
          assignedServiceIds={
            editing === "new"
              ? []
              : (links.data ?? []).filter((l) => l.staff_id === editing.id).map((l) => l.service_id)
          }
          onClose={() => setEditing(null)}
          onSaved={invalidate}
        />
      )}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Team members with bookings can't be removed — deactivate them instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleting) del.mutate(deleting);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StaffDialog({
  salonId,
  staff,
  assignedServiceIds,
  onClose,
  onSaved,
}: {
  salonId: string;
  staff: Staff | null;
  assignedServiceIds: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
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
  const [serviceIds, setServiceIds] = useState<string[]>(assignedServiceIds);
  const [workingDays, setWorkingDays] = useState<number[]>(staff?.working_days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [leaveDate, setLeaveDate] = useState("");
  const leave = useQuery({
    queryKey: ["owner", "staff-leave", staff?.id],
    enabled: !!staff,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff_leave")
        .select("leave_date, reason")
        .eq("staff_id", staff!.id)
        .gte("leave_date", istDateString())
        .order("leave_date");
      if (error) throw error;
      return data ?? [];
    },
  });
  const qcLeave = useQueryClient();
  const changeLeave = useMutation({
    mutationFn: async ({ date, add }: { date: string; add: boolean }) => {
      const { error } = add
        ? await supabase.from("staff_leave").insert({ staff_id: staff!.id, leave_date: date })
        : await supabase.from("staff_leave").delete().eq("staff_id", staff!.id).eq("leave_date", date);
      if (error) throw error;
    },
    onSuccess: () => {
      setLeaveDate("");
      qcLeave.invalidateQueries({ queryKey: ["owner", "staff-leave", staff?.id] });
      qcLeave.invalidateQueries({ queryKey: ["slots"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const [avatar, setAvatar] = useState<string | null>(staff?.avatar_url ?? null);
  const [portfolio, setPortfolio] = useState<string[]>(staff?.portfolio_urls ?? []);
  const [uploading, setUploading] = useState(false);
  const upload = async (files: FileList | null, target: "avatar" | "portfolio") => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const list = Array.from(files).slice(0, target === "avatar" ? 1 : 20 - portfolio.length);
      const urls: string[] = [];
      for (const f of list) urls.push(await uploadMedia("staff-portfolio", salonId, f));
      if (target === "avatar") setAvatar(urls[0] ?? null);
      else setPortfolio((p) => [...p, ...urls].slice(0, 20));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };
  const [form, setForm] = useState({
    name: staff?.name ?? "",
    title: staff?.title ?? "",
    years: staff?.years_experience != null ? String(staff.years_experience) : "",
    phone: staff?.phone ?? "",
    specialties: staff?.specialties.join(", ") ?? "",
    bio: staff?.bio ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: async () => {
      const p = schema.safeParse(form);
      if (!p.success) {
        const errs: Record<string, string> = {};
        p.error.issues.forEach((i) => (errs[String(i.path[0])] = i.message));
        setErrors(errs);
        throw new Error("Please fix the highlighted fields");
      }
      const row = {
        name: p.data.name,
        title: p.data.title || null,
        years_experience: p.data.years === "" ? null : Number(p.data.years),
        specialties: p.data.specialties
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 8)
          .map((x) => x.slice(0, 30)),
        bio: p.data.bio || null,
        phone: p.data.phone || null,
        avatar_url: avatar,
        working_days: workingDays.length ? [...workingDays].sort() : [0, 1, 2, 3, 4, 5, 6],
        portfolio_urls: portfolio,
      };
      let staffId = staff?.id;
      if (staff) {
        const { error } = await supabase.from("staff").update(row).eq("id", staff.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("staff")
          .insert({ ...row, salon_id: salonId })
          .select("id")
          .single();
        if (error) throw error;
        staffId = data.id;
      }
      // Replace this member's service assignments with the ticked ones.
      const { error: delErr } = await supabase.from("staff_services").delete().eq("staff_id", staffId!);
      if (delErr) throw delErr;
      if (serviceIds.length) {
        const { error: insErr } = await supabase
          .from("staff_services")
          .insert(serviceIds.map((service_id) => ({ staff_id: staffId!, service_id })));
        if (insErr) throw insErr;
      }
    },
    onSuccess: () => {
      toast.success(staff ? "Team member updated" : "Team member added");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const err = (k: string) =>
    errors[k] && (
      <p role="alert" className="text-sm text-destructive">
        {errors[k]}
      </p>
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {staff ? "Edit team member" : "Add team member"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="staff-form"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-name">Name</Label>
            <Input
              id="st-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            {err("name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-title">Title</Label>
            <Input
              id="st-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Senior Barber"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="st-years">Years of experience</Label>
            <Input
              id="st-years"
              inputMode="numeric"
              value={form.years}
              onChange={(e) => setForm({ ...form, years: e.target.value })}
            />
            {err("years")}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-phone">Mobile number</Label>
            <Input
              id="st-phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="98765 43210"
            />
            {err("phone")}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-photo">Profile photo</Label>
            <div className="flex items-center gap-3">
              {avatar ? (
                <img src={avatar} alt="" className="size-14 rounded-full object-cover" />
              ) : (
                <span className="grid size-14 place-items-center rounded-full bg-muted text-sm text-muted-foreground">
                  {initials(form.name)}
                </span>
              )}
              <Input
                id="st-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void upload(e.target.files, "avatar")}
              />
              {avatar && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setAvatar(null)}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-portfolio">Portfolio photos ({portfolio.length}/20)</Label>
            {portfolio.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {portfolio.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPortfolio((p) => p.filter((u) => u !== url))}
                    className="relative"
                    aria-label="Remove portfolio photo"
                  >
                    <img src={url} alt="" className="size-16 rounded-lg object-cover" />
                    <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-destructive text-xs text-destructive-foreground">
                      ×
                    </span>
                  </button>
                ))}
              </div>
            )}
            <Input
              id="st-portfolio"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={portfolio.length >= 20}
              onChange={(e) => void upload(e.target.files, "portfolio")}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Working days</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={workingDays.includes(i)}
                  onClick={() =>
                    setWorkingDays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))
                  }
                  className={`rounded-full border px-3 py-1 text-sm ${
                    workingDays.includes(i) ? "border-primary bg-accent text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          {staff && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="st-leave">Leave days (not bookable)</Label>
              <div className="flex gap-2">
                <Input
                  id="st-leave"
                  type="date"
                  min={istDateString()}
                  value={leaveDate}
                  onChange={(e) => setLeaveDate(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!leaveDate || changeLeave.isPending}
                  onClick={() => changeLeave.mutate({ date: leaveDate, add: true })}
                >
                  Add
                </Button>
              </div>
              {leave.data && leave.data.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {leave.data.map((l) => (
                    <button
                      key={l.leave_date}
                      type="button"
                      onClick={() => changeLeave.mutate({ date: l.leave_date, add: false })}
                      className="rounded-full border border-border px-3 py-1 text-xs"
                      aria-label={`Remove leave on ${l.leave_date}`}
                    >
                      {l.leave_date} ×
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Services this member performs</Label>
            {services.data?.length ? (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {services.data.map((sv) => (
                  <label key={sv.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={serviceIds.includes(sv.id)}
                      onChange={(e) =>
                        setServiceIds((ids) =>
                          e.target.checked ? [...ids, sv.id] : ids.filter((x) => x !== sv.id),
                        )
                      }
                    />
                    {sv.name}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Add services first, then assign them here.</p>
            )}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-spec">Specialties (comma separated)</Label>
            <Input
              id="st-spec"
              value={form.specialties}
              onChange={(e) => setForm({ ...form, specialties: e.target.value })}
              placeholder="Fades, Beard design"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="st-bio">Short bio</Label>
            <Textarea
              id="st-bio"
              maxLength={500}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" variant="hero" disabled={m.isPending || uploading}>
            {uploading ? "Uploading…" : m.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
