import type { AppRole } from "@/lib/types";

/**
 * Each account sees one side of BaRbaR:
 * admin → everything; salon owner → the salon dashboard; customer → the customer side.
 * The database enforces data access separately; this only decides which pages open.
 */
export type AccountKind = "admin" | "owner" | "customer";

export function accountKind(roles: readonly AppRole[]): AccountKind {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("salon_owner")) return "owner";
  return "customer";
}

/** Where each kind of account lands after signing in. */
export function homeFor(kind: AccountKind): "/admin" | "/owner" | "/home" {
  return kind === "admin" ? "/admin" : kind === "owner" ? "/owner" : "/home";
}

const OWNER_PAGES = ["/owner", "/profile"];
const CUSTOMER_PAGES = ["/home", "/bookings", "/book", "/profile"];

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

/** Whether a signed-in account may open a page that needs signing in. */
export function canOpen(kind: AccountKind, path: string): boolean {
  if (kind === "admin") return true;
  const allowed = kind === "owner" ? OWNER_PAGES : CUSTOMER_PAGES;
  return allowed.some((base) => under(path, base));
}
