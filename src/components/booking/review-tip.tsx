import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandCoins, Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/errors";
import { formatINR, rupeesToPaise } from "@/lib/format";
import { uploadMedia } from "@/lib/upload";

const TIP_PRESETS = [5000, 10000, 20000];

/** Review (5 or 10 scale, text, photos, a video) and an optional tip for a completed booking. */
export function ReviewAndTip({ bookingId, customerId }: { bookingId: string; customerId: string }) {
  const qc = useQueryClient();
  const existing = useQuery({
    queryKey: ["booking-feedback", bookingId],
    queryFn: async () => {
      const [review, tips] = await Promise.all([
        supabase.from("reviews").select("*").eq("booking_id", bookingId).maybeSingle(),
        supabase.from("tips").select("amount_paise, created_at").eq("booking_id", bookingId),
      ]);
      if (review.error) throw review.error;
      if (tips.error) throw tips.error;
      return { review: review.data, tips: tips.data ?? [] };
    },
  });

  const [scale, setScale] = useState<"five" | "ten">("five");
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [video, setVideo] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [tip, setTip] = useState("");
  const max = scale === "five" ? 5 : 10;

  const upload = async (files: FileList | null, kind: "photo" | "video") => {
    if (!files?.length) return;
    setUploading(true);
    try {
      if (kind === "video") {
        setVideo(await uploadMedia("review-media", customerId, files[0]!));
      } else {
        const urls: string[] = [];
        for (const f of Array.from(files).slice(0, 5 - photos.length)) {
          urls.push(await uploadMedia("review-media", customerId, f));
        }
        setPhotos((p) => [...p, ...urls].slice(0, 5));
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const review = useMutation({
    mutationFn: async () => {
      if (rating < 1 || rating > max) throw new Error("Choose a rating");
      const { error } = await supabase.rpc("create_review", {
        _booking_id: bookingId,
        _rating: rating,
        _scale: scale,
        ...(text.trim() ? { _text: text.trim() } : {}),
        _photo_urls: photos,
        ...(video ? { _video_url: video } : {}),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Thanks for your review!");
      qc.invalidateQueries({ queryKey: ["booking-feedback", bookingId] });
      qc.invalidateQueries({ queryKey: ["salon"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const addTip = useMutation({
    mutationFn: async (paise: number) => {
      const { error } = await supabase.rpc("add_tip", { _booking_id: bookingId, _amount_paise: paise });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tip added. Thank you!");
      setTip("");
      qc.invalidateQueries({ queryKey: ["booking-feedback", bookingId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (existing.isLoading) return null;
  const done = existing.data?.review;
  const tipped = (existing.data?.tips ?? []).reduce((s, t) => s + t.amount_paise, 0);

  return (
    <div className="mt-6 space-y-4">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Star className="size-5 text-primary" aria-hidden="true" /> Your review
        </h2>
        {done ? (
          <div className="mt-3 text-sm">
            <p className="font-semibold">
              {done.rating} / {done.rating_scale === "ten" ? 10 : 5}
            </p>
            {done.body && <p className="mt-1 text-muted-foreground">{done.body}</p>}
            {done.photo_urls.length > 0 && (
              <div className="mt-2 flex gap-2 overflow-x-auto">
                {done.photo_urls.map((u) => (
                  <img key={u} src={u} alt="" className="size-16 rounded-lg object-cover" />
                ))}
              </div>
            )}
            {done.video_urls[0] && (
              <video src={done.video_urls[0]} controls className="mt-2 max-h-48 rounded-lg" />
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Rate out of</span>
              {(["five", "ten"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setScale(s);
                    setRating(0);
                  }}
                  className={`rounded-full border px-3 py-1 ${scale === s ? "border-primary bg-accent text-primary" : "border-border"}`}
                >
                  {s === "five" ? "5" : "10"}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Rating">
              {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  onClick={() => setRating(n)}
                  className={`grid size-9 place-items-center rounded-lg border text-sm font-semibold ${
                    n <= rating ? "border-primary bg-primary text-primary-foreground" : "border-border"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <div>
              <Label htmlFor="review-text">Tell others about your visit (optional)</Label>
              <Textarea
                id="review-text"
                className="mt-1"
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="review-photos">Photos ({photos.length}/5)</Label>
                <Input
                  id="review-photos"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  disabled={photos.length >= 5}
                  onChange={(e) => void upload(e.target.files, "photo")}
                />
              </div>
              <div>
                <Label htmlFor="review-video">Video (optional, up to 50 MB)</Label>
                <Input
                  id="review-video"
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm"
                  onChange={(e) => void upload(e.target.files, "video")}
                />
              </div>
            </div>
            {(photos.length > 0 || video) && (
              <p className="text-xs text-muted-foreground">
                {photos.length} photo(s){video ? " and 1 video" : ""} ready
              </p>
            )}
            <Button
              variant="hero"
              disabled={uploading || review.isPending || rating === 0}
              onClick={() => review.mutate()}
            >
              {uploading ? "Uploading…" : review.isPending ? "Posting…" : "Post review"}
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <HandCoins className="size-5 text-primary" aria-hidden="true" /> Tip your stylist
        </h2>
        {tipped > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">You've tipped {formatINR(tipped)}. Thank you!</p>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          Optional. Pay the tip at the salon; it's recorded for your stylist.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {TIP_PRESETS.map((p) => (
            <Button
              key={p}
              variant="outline"
              size="sm"
              disabled={addTip.isPending}
              onClick={() => addTip.mutate(p)}
            >
              {formatINR(p)}
            </Button>
          ))}
          <Input
            className="w-28"
            inputMode="decimal"
            placeholder="Other ₹"
            value={tip}
            onChange={(e) => setTip(e.target.value)}
            aria-label="Tip amount in rupees"
          />
          <Button
            size="sm"
            variant="hero"
            disabled={addTip.isPending || !tip}
            onClick={() => {
              const paise = rupeesToPaise(tip);
              if (paise === null) toast.error("Enter a valid amount");
              else addTip.mutate(paise);
            }}
          >
            Add tip
          </Button>
        </div>
      </section>
    </div>
  );
}
