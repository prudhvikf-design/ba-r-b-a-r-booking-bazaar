import { Check, Circle } from "lucide-react";
import type { ReadinessItem } from "@/lib/salon-readiness";

/** Compact list of what a salon has filled in and what is still missing. */
export function ReadinessChecklist({ items }: { items: ReadinessItem[] }) {
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {items.map((i) => (
        <li key={i.key} className="flex items-center gap-2 text-sm">
          {i.done ? (
            <Check className="size-4 text-success" aria-hidden="true" />
          ) : (
            <Circle className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          <span className={i.done ? "text-foreground" : "text-muted-foreground"}>
            {i.label}
            <span className="sr-only">{i.done ? " (done)" : " (missing)"}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
