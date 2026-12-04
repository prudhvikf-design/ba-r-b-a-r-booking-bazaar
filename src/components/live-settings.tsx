import type { ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { Info, Megaphone, Wrench } from "lucide-react";
import { useAppSettings } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";

/** Announcement set on the backend dashboard, shown on every screen as soon as it is saved. */
export function LiveAnnouncement() {
  const { settings } = useAppSettings();
  const a = settings.announcement;
  if (!a.active || !a.text.trim()) return null;
  return (
    <div
      role="status"
      className={`border-b px-4 py-2 text-center text-sm ${a.level === "warning" ? "border-warning/50 bg-warning/15" : "border-primary/30 bg-accent text-accent-foreground"}`}
    >
      <Megaphone className="mr-2 inline size-4 align-[-2px]" aria-hidden="true" />
      {a.text}
    </div>
  );
}

/** While maintenance is on, customers and salon owners see a notice; admins can still sign in and work. */
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { settings } = useAppSettings();
  const { hasRole } = useAuth();
  const { pathname } = useLocation();
  const staffPath = pathname.startsWith("/admin") || pathname.startsWith("/backend");
  if (!settings.maintenance.active || hasRole("admin") || staffPath) {
    return (
      <>
        {settings.maintenance.active && hasRole("admin") && (
          <p className="bg-destructive/15 px-4 py-1 text-center text-xs">
            <Info className="mr-1 inline size-3" aria-hidden="true" /> Maintenance mode is on: customers and salon owners can't use the app.
          </p>
        )}
        {children}
      </>
    );
  }
  return (
    <div className="container-page flex justify-center py-20">
      <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center">
        <Wrench className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold">We'll be right back</h1>
        <p className="mt-2 text-muted-foreground">{settings.maintenance.message}</p>
      </div>
    </div>
  );
}
