/** URL-safe slug, same shape the database allows (^[a-z0-9-]{2,140}$). */
export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
  return slug.length >= 2 ? slug : "salon";
}

/** Categories in use across services, with how many services use each, A–Z. */
export function categoryCounts(
  services: { category: string }[],
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of services) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Tidy a typed category: trimmed, single spaces, first letter capital, 2–40 chars. */
export function cleanCategory(input: string): string | null {
  const t = input.trim().replace(/\s+/g, " ");
  if (t.length < 2 || t.length > 40) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
