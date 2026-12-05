import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Radio, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveAppSettings, useAppSettings, type AppSettings } from "@/lib/app-settings";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

/** Settings that apply live to the customer app, salon owner app and admin dashboard. */
export function LiveControls() {
  const qc = useQueryClient();
  const { settings, tableReady, updatedAt, loading } = useAppSettings();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(settings), [settings]);

  const set = <K extends keyof AppSettings>(k: K, patch: Partial<AppSettings[K]>) =>
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch } }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const save = async () => {
    setSaving(true);
    try {
      await saveAppSettings(draft);
      await qc.invalidateQueries({ queryKey: ["app-settings"] });
      toast.success("Saved. Live on every open customer, salon and admin screen.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-primary/40 bg-card p-4" aria-labelledby="live-controls">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="live-controls" className="flex items-center gap-2 font-semibold">
            <Radio className="size-4 text-primary" /> Live controls
          </h2>
          <p className="text-xs text-muted-foreground">
            Changes apply instantly to the customer app, salon owner app and admin dashboard. No app update needed.
            {updatedAt ? ` Last saved ${formatDateTime(updatedAt)}.` : ""}
          </p>
        </div>
        <Button variant="hero" size="sm" disabled={!tableReady || !dirty || saving} onClick={() => void save()}>
          <Save /> {saving ? "Saving…" : "Save and publish"}
        </Button>
      </div>

      {!loading && !tableReady && (
        <p className="mt-3 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm" role="status">
          Live controls need one database change in Lovable (the <code>app_settings</code> table). Until then the app
          uses the defaults shown here.
        </p>
      )}

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <fieldset className="space-y-3" disabled={!tableReady}>
          <legend className="mb-1 text-sm font-semibold">Announcement banner</legend>
          <Toggle id="ann-on" label="Show banner to everyone" checked={draft.announcement.active} onChange={(v) => set("announcement", { active: v })} />
          <Textarea
            aria-label="Announcement text"
            maxLength={200}
            placeholder="e.g. 20% off haircuts this weekend"
            value={draft.announcement.text}
            onChange={(e) => set("announcement", { text: e.target.value })}
          />
          <Select value={draft.announcement.level} onValueChange={(v) => set("announcement", { level: v as "info" | "warning" })}>
            <SelectTrigger className="w-40" aria-label="Banner style">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="info">Information</SelectItem>
              <SelectItem value="warning">Warning</SelectItem>
            </SelectContent>
          </Select>
        </fieldset>

        <fieldset className="space-y-3" disabled={!tableReady}>
          <legend className="mb-1 text-sm font-semibold">Features</legend>
          <Toggle id="f-book" label="Customers can make new bookings" checked={draft.features.bookingsOpen} onChange={(v) => set("features", { bookingsOpen: v })} />
          <Toggle id="f-otp" label="Require mobile OTP before browsing salons" checked={draft.features.requirePhoneOtp} onChange={(v) => set("features", { requirePhoneOtp: v })} />
          <Toggle id="f-pay" label="Offer online payment (once payments are set up)" checked={draft.features.onlinePayments} onChange={(v) => set("features", { onlinePayments: v })} />
        </fieldset>

        <fieldset className="space-y-3" disabled={!tableReady}>
          <legend className="mb-1 text-sm font-semibold">Maintenance</legend>
          <Toggle id="m-on" label="Maintenance mode (admins can still work)" checked={draft.maintenance.active} onChange={(v) => set("maintenance", { active: v })} />
          <Textarea aria-label="Maintenance message" maxLength={200} value={draft.maintenance.message} onChange={(e) => set("maintenance", { message: e.target.value })} />
        </fieldset>

        <fieldset className="space-y-3" disabled={!tableReady}>
          <legend className="mb-1 text-sm font-semibold">Support contact</legend>
          <div className="space-y-1.5">
            <Label htmlFor="s-email">Support email</Label>
            <Input id="s-email" type="email" value={draft.support.email} onChange={(e) => set("support", { email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-phone">Support phone</Label>
            <Input id="s-phone" type="tel" value={draft.support.phone} onChange={(e) => set("support", { phone: e.target.value })} />
          </div>
        </fieldset>
      </div>
    </section>
  );
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
