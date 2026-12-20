import { supabase } from "@/integrations/supabase/client";

export type MediaBucket = "review-media" | "staff-portfolio" | "salon-media";

const LIMITS: Record<MediaBucket, number> = {
  "review-media": 50 * 1024 * 1024,
  "staff-portfolio": 10 * 1024 * 1024,
  "salon-media": 10 * 1024 * 1024,
};

/**
 * Upload a file to a public bucket and return its public URL.
 * `folder` must be the uploader's own id (reviews) or the salon id (salon and staff media):
 * storage rules only accept those.
 */
export async function uploadMedia(bucket: MediaBucket, folder: string, file: File): Promise<string> {
  if (file.size > LIMITS[bucket]) {
    throw new Error(`File is too large (max ${Math.round(LIMITS[bucket] / 1024 / 1024)} MB)`);
  }
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const path = `${folder}/${crypto.randomUUID()}.${ext || "bin"}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
