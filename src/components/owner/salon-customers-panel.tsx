import { useState } from "react";
import { CalendarClock, Phone, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states";
import { formatDateTime, formatINR } from "@/lib/format";
import { salonCustomers, type CustomerBooking } from "@/lib/salon-customers";

export function SalonCustomersPanel({ rows }: { rows: CustomerBooking[] }) {
  const [filter, setFilter] = useState("");
  const all = salonCustomers(rows);
  if (!all.length) {
    return (
      <EmptyState
        icon={<Users className="size-5" />}
        title="No customers yet"
        description="Customers appear here after their first booking."
      />
    );
  }
  const f = filter.trim().toLowerCase();
  const list = f
    ? all.filter((c) =>
        `${c.name} ${c.phone ?? ""} ${c.services.map((s) => s.name).join(" ")}`
          .toLowerCase()
          .includes(f),
      )
    : all;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {all.length} customer{all.length === 1 ? "" : "s"} ·{" "}
          {all.filter((c) => c.upcoming > 0).length} with upcoming visits
        </p>
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search name, phone or service"
          className="max-w-xs"
          aria-label="Search customers"
        />
      </div>
      <ul className="space-y-3">
        {list.map((c) => (
          <li key={c.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{c.name}</p>
                {c.phone && (
                  <a
                    href={`tel:${c.phone.replace(/\s/g, "")}`}
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    <Phone className="size-3" aria-hidden="true" /> {c.phone}
                  </a>
                )}
              </div>
              <div className="text-right text-sm">
                <p className="font-semibold">{formatINR(c.spentPaise)}</p>
                <p className="text-xs text-muted-foreground">
                  {c.visits} visit{c.visits === 1 ? "" : "s"}
                  {c.noShows > 0 ? ` · ${c.noShows} no-show${c.noShows === 1 ? "" : "s"}` : ""}
                </p>
              </div>
            </div>
            {c.nextVisit && (
              <p className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
                <CalendarClock className="size-4" aria-hidden="true" /> Wants{" "}
                <span className="font-semibold">{c.wants.join(", ")}</span> · next on{" "}
                {formatDateTime(c.nextVisit)}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.services.slice(0, 6).map((s) => (
                <Badge key={s.name} variant="secondary">
                  {s.name} × {s.count}
                </Badge>
              ))}
            </div>
            {c.lastNote && (
              <p className="mt-2 text-sm text-muted-foreground">Latest note: “{c.lastNote}”</p>
            )}
            {c.lastVisit && (
              <p className="mt-1 text-xs text-muted-foreground">
                Last visit {formatDateTime(c.lastVisit)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
