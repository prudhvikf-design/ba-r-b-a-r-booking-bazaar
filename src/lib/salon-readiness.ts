/**
 * What a salon must have before an admin approves it to go live.
 * Pure function so the owner dashboard and the admin approval list agree.
 */
export type ReadinessInput = {
  cover_image: string | null;
  description: string | null;
  phone: string | null;
  services: { is_active: boolean }[];
  staff: { is_active: boolean }[];
  salon_hours: { is_closed: boolean }[];
};

export type ReadinessItem = { key: string; label: string; done: boolean };

export function salonReadiness(s: ReadinessInput): {
  items: ReadinessItem[];
  done: number;
  total: number;
  ready: boolean;
} {
  const items: ReadinessItem[] = [
    { key: "photo", label: "Cover photo", done: !!s.cover_image },
    {
      key: "description",
      label: "Description",
      done: (s.description ?? "").trim().length >= 20,
    },
    { key: "phone", label: "Contact phone", done: !!s.phone?.trim() },
    {
      key: "hours",
      label: "Opening hours",
      done: s.salon_hours.some((h) => !h.is_closed),
    },
    {
      key: "services",
      label: "Services and prices",
      done: s.services.some((x) => x.is_active),
    },
    {
      key: "staff",
      label: "Hairstylist details",
      done: s.staff.some((x) => x.is_active),
    },
  ];
  const done = items.filter((i) => i.done).length;
  return { items, done, total: items.length, ready: done === items.length };
}
