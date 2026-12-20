import { formatINR } from "@/lib/format";

export type DiscountKind = "percent" | "amount" | "price";

export interface OfferLike {
  discount_percent: number | null;
  discount_paise: number | null;
  promotional_price_paise: number | null;
}

export function discountKind(o: OfferLike): DiscountKind {
  if (o.discount_percent != null) return "percent";
  if (o.discount_paise != null) return "amount";
  return "price";
}

/** Short badge text such as "20% off", "₹50 off" or "Now ₹199". */
export function offerBadge(o: OfferLike): string {
  if (o.discount_percent != null) return `${Number(o.discount_percent)}% off`;
  if (o.discount_paise != null) return `${formatINR(o.discount_paise)} off`;
  if (o.promotional_price_paise != null) return `Now ${formatINR(o.promotional_price_paise)}`;
  return "Offer";
}

/** The offer price for a service price, never below zero. */
export function offerPricePaise(o: OfferLike, pricePaise: number): number {
  if (o.discount_percent != null)
    return Math.max(0, Math.round(pricePaise * (1 - Number(o.discount_percent) / 100)));
  if (o.discount_paise != null) return Math.max(0, pricePaise - o.discount_paise);
  if (o.promotional_price_paise != null) return Math.min(pricePaise, o.promotional_price_paise);
  return pricePaise;
}

/** Start of a YYYY-MM-DD day in India, as an ISO instant. */
export function istDayStart(date: string): string {
  return new Date(`${date}T00:00:00+05:30`).toISOString();
}

/** End of a YYYY-MM-DD day in India (23:59:59), as an ISO instant. */
export function istDayEnd(date: string): string {
  return new Date(`${date}T23:59:59+05:30`).toISOString();
}

/** The India date (YYYY-MM-DD) of an ISO instant. */
export function istDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
}
