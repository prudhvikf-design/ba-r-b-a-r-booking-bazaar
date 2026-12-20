import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { salonSchema } from "@/components/owner/register-salon";
import { COVER_PRESETS } from "@/lib/salon-images";
import { CITIES, type Salon, type SalonGender } from "@/lib/types";
import { errorMessage } from "@/lib/errors";
import { uploadMedia } from "@/lib/upload";

export function SalonProfileForm({ salon }: { salon: Salon }) {
  const qc = useQueryClient();
  const init = () => ({
    name: salon.name,
    tagline: salon.tagline ?? "",
    city: salon.city,
    area: salon.area,
    address_line: salon.address_line,
    pincode: salon.pincode ?? "",
    phone: salon.phone ?? "",
    gender: salon.gender as SalonGender,
    description: salon.description ?? "",
    amenities: salon.amenities.join(", "),
    cover_image: salon.cover_image ?? "demo:3",
    state: salon.state ?? "",
    upi_id: salon.upi_id ?? "",
    latitude: salon.latitude != null ? String(salon.latitude) : "",
    longitude: salon.longitude != null ? String(salon.longitude) : "",
  });
  const [logo, setLogo] = useState<string | null>(salon.logo_url);
  const [photos, setPhotos] = useState<string[]>(salon.photo_urls);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    setLogo(salon.logo_url);
    setPhotos(salon.photo_urls);
  }, [salon.id, salon.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const upload = async (files: FileList | null, target: "logo" | "cover" | "photos") => {
    if (!files?.length) return;
    setUploading(true);
    try {
      if (target === "photos") {
        const urls: string[] = [];
        for (const f of Array.from(files).slice(0, 20 - photos.length)) {
          urls.push(await uploadMedia("salon-media", salon.id, f));
        }
        setPhotos((p) => [...p, ...urls].slice(0, 20));
      } else {
        const url = await uploadMedia("salon-media", salon.id, files[0]!);
        if (target === "logo") setLogo(url);
        else setForm((f) => ({ ...f, cover_image: url }));
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };
  const useMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Location isn't available on this device");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setForm((f) => ({
          ...f,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        })),
      () => toast.error("Couldn't get your location. Allow location access and try again."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const [form, setForm] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => setForm(init()), [salon.id, salon.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = useMutation({
    mutationFn: async () => {
      const p = salonSchema.safeParse(form);
      if (!p.success) {
        const errs: Record<string, string> = {};
        p.error.issues.forEach((i) => (errs[String(i.path[0])] = i.message));
        setErrors(errs);
        throw new Error("Please fix the highlighted fields");
      }
      if (form.tagline.length > 160) throw new Error("Tagline must be under 160 characters");
      setErrors({});
      const lat = form.latitude.trim() === "" ? null : Number(form.latitude);
      const lng = form.longitude.trim() === "" ? null : Number(form.longitude);
      if ((lat === null) !== (lng === null)) throw new Error("Enter both latitude and longitude");
      if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90))
        throw new Error("Latitude must be between -90 and 90");
      if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180))
        throw new Error("Longitude must be between -180 and 180");
      if (form.upi_id.trim() && !/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/.test(form.upi_id.trim()))
        throw new Error("Enter a valid UPI ID, e.g. salonname@okaxis");
      const amenities = form.amenities
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
        .slice(0, 12)
        .map((a) => a.slice(0, 30));
      const { error } = await supabase
        .from("salons")
        .update({
          name: p.data.name,
          tagline: form.tagline.trim() || null,
          city: p.data.city,
          area: p.data.area,
          address_line: p.data.address_line,
          pincode: p.data.pincode || null,
          phone: p.data.phone || null,
          gender: p.data.gender,
          description: p.data.description || null,
          amenities,
          cover_image: form.cover_image,
          state: form.state.trim() || null,
          upi_id: form.upi_id.trim() || null,
          latitude: lat,
          longitude: lng,
          logo_url: logo,
          photo_urls: photos,
        })
        .eq("id", salon.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Salon profile saved");
      qc.invalidateQueries({ queryKey: ["owner"] });
      qc.invalidateQueries({ queryKey: ["salon"] });
      qc.invalidateQueries({ queryKey: ["salons"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const set =
    (k: keyof ReturnType<typeof init>) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [k]: e.target.value });
  const err = (k: string) =>
    errors[k] && (
      <p role="alert" className="text-sm text-destructive">
        {errors[k]}
      </p>
    );

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        m.mutate();
      }}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-name">Salon name</Label>
        <Input id="sp-name" value={form.name} onChange={set("name")} />
        {err("name")}
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-tagline">Tagline</Label>
        <Input
          id="sp-tagline"
          value={form.tagline}
          onChange={set("tagline")}
          maxLength={160}
          placeholder="e.g. Precision fades & beard care"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-city">City</Label>
        <Input
          id="sp-city"
          list="sp-city-suggestions"
          autoComplete="address-level2"
          maxLength={60}
          value={form.city}
          onChange={set("city")}
          placeholder="Type your city or town"
        />
        <datalist id="sp-city-suggestions">
          {CITIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-state">State</Label>
        <Input
          id="sp-state"
          autoComplete="address-level1"
          maxLength={60}
          value={form.state}
          onChange={set("state")}
          placeholder="Andhra Pradesh"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-area">Area</Label>
        <Input id="sp-area" value={form.area} onChange={set("area")} />
        {err("area")}
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-addr">Street address</Label>
        <Input id="sp-addr" value={form.address_line} onChange={set("address_line")} />
        {err("address_line")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-pin">PIN code</Label>
        <Input
          id="sp-pin"
          inputMode="numeric"
          maxLength={6}
          value={form.pincode}
          onChange={set("pincode")}
        />
        {err("pincode")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-phone">Mobile number *</Label>
        <Input id="sp-phone" type="tel" value={form.phone} onChange={set("phone")} />
        {err("phone")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-upi">UPI ID (for customer payments)</Label>
        <Input
          id="sp-upi"
          value={form.upi_id}
          onChange={set("upi_id")}
          placeholder="salonname@okaxis"
          autoCapitalize="none"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-gender">Serves</Label>
        <Select
          value={form.gender}
          onValueChange={(v) => setForm({ ...form, gender: v as SalonGender })}
        >
          <SelectTrigger id="sp-gender">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unisex">Everyone (unisex)</SelectItem>
            <SelectItem value="men">Men</SelectItem>
            <SelectItem value="women">Women</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sp-amen">Amenities (comma separated)</Label>
        <Input
          id="sp-amen"
          value={form.amenities}
          onChange={set("amenities")}
          placeholder="AC, UPI, Parking"
        />
      </div>
      <fieldset className="space-y-2 sm:col-span-2">
        <legend className="text-sm font-medium">Map location (for "Near me" search)</legend>
        <div className="grid grid-cols-2 gap-3">
          <Input
            aria-label="Latitude"
            inputMode="decimal"
            value={form.latitude}
            onChange={set("latitude")}
            placeholder="Latitude e.g. 13.628756"
          />
          <Input
            aria-label="Longitude"
            inputMode="decimal"
            value={form.longitude}
            onChange={set("longitude")}
            placeholder="Longitude e.g. 79.419179"
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={useMyLocation}>
          Use my current location (stand inside your salon)
        </Button>
      </fieldset>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-logo">Salon logo</Label>
        <div className="flex items-center gap-3">
          {logo && <img src={logo} alt="" className="size-14 rounded-lg border object-cover" />}
          <Input
            id="sp-logo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void upload(e.target.files, "logo")}
          />
          {logo && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setLogo(null)}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-photos">Salon photos ({photos.length}/20)</Label>
        {photos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {photos.map((url) => (
              <button
                key={url}
                type="button"
                className="relative"
                aria-label="Remove photo"
                onClick={() => setPhotos((p) => p.filter((u) => u !== url))}
              >
                <img src={url} alt="" className="size-20 rounded-lg object-cover" />
                <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-destructive text-xs text-destructive-foreground">
                  ×
                </span>
              </button>
            ))}
          </div>
        )}
        <Input
          id="sp-photos"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={photos.length >= 20}
          onChange={(e) => void upload(e.target.files, "photos")}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="sp-desc">About</Label>
        <Textarea
          id="sp-desc"
          rows={4}
          value={form.description}
          onChange={set("description")}
          maxLength={2000}
        />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">Cover photo</legend>
        <div className="grid grid-cols-3 gap-3" role="radiogroup">
          {COVER_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={form.cover_image === p.key}
              aria-label={p.label}
              onClick={() => setForm({ ...form, cover_image: p.key })}
              className={`overflow-hidden rounded-lg border-2 transition ${form.cover_image === p.key ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"}`}
            >
              <img
                src={p.src}
                alt=""
                loading="lazy"
                width={1200}
                height={800}
                className="aspect-[3/2] w-full object-cover"
              />
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          {/^https:/.test(form.cover_image) && (
            <img src={form.cover_image} alt="" className="h-14 w-20 rounded-lg object-cover ring-2 ring-primary" />
          )}
          <Input
            aria-label="Upload your own cover photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void upload(e.target.files, "cover")}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Pick a preset or upload your own cover.</p>
      </fieldset>
      <div className="sm:col-span-2">
        <Button type="submit" variant="hero" disabled={m.isPending || uploading}>
          {uploading ? "Uploading…" : m.isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
