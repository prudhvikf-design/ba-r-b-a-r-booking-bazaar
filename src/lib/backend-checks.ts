import { addDaysToDateString, istDateString } from "@/lib/format";

export interface SignupUser {
  created_at: string;
  email: string | null;
}

/** Daily sign-ups for the last `days` IST days, split by how people joined. */
export function signupSeries(users: readonly SignupUser[], now: Date = new Date(), days = 30) {
  const today = istDateString(now);
  const first = addDaysToDateString(today, -(days - 1));
  const map = new Map<string, { date: string; email: number; phone: number }>();
  for (let i = 0; i < days; i++) {
    const d = addDaysToDateString(first, i);
    map.set(d, { date: d, email: 0, phone: 0 });
  }
  let phoneTotal = 0;
  for (const u of users) {
    const isPhone = !!u.email?.endsWith("@phone.barbar.invalid");
    if (isPhone) phoneTotal++;
    const p = map.get(istDateString(new Date(u.created_at)));
    if (p) p[isPhone ? "phone" : "email"]++;
  }
  const series = [...map.values()];
  return {
    series,
    last30: series.reduce((n, p) => n + p.email + p.phone, 0),
    phoneTotal,
    emailTotal: users.length - phoneTotal,
  };
}

export interface CheckBooking {
  id: string;
  start_at: string;
  status: string;
  salons?: { name: string } | null;
}
export interface CheckSalon {
  id: string;
  name: string;
  status: string;
  created_at: string;
  is_demo: boolean;
}

export interface DataIssue {
  key: string;
  level: "warning" | "info";
  title: string;
  detail: string;
}

/** Things an operator should look at: stale requests, slow approvals, salons with nothing to book. */
export function dataIssues(
  bookings: readonly CheckBooking[],
  salons: readonly CheckSalon[],
  activeServiceSalonIds: ReadonlySet<string>,
  now: number = Date.now(),
): DataIssue[] {
  const issues: DataIssue[] = [];
  const stale = bookings.filter(
    (b) => b.status === "pending" && new Date(b.start_at).getTime() < now,
  );
  if (stale.length) {
    issues.push({
      key: "stale-pending",
      level: "warning",
      title: `${stale.length} booking request${stale.length === 1 ? "" : "s"} never confirmed`,
      detail: `Still pending after the appointment time${stale[0]?.salons?.name ? `, e.g. at ${stale[0].salons.name}` : ""}. Owners should confirm or cancel.`,
    });
  }
  const slow = salons.filter(
    (s) => s.status === "pending" && now - new Date(s.created_at).getTime() > 3 * 86_400_000,
  );
  if (slow.length) {
    issues.push({
      key: "slow-approval",
      level: "warning",
      title: `${slow.length} salon${slow.length === 1 ? "" : "s"} waiting more than 3 days for approval`,
      detail: slow
        .slice(0, 3)
        .map((s) => s.name)
        .join(", "),
    });
  }
  const empty = salons.filter(
    (s) => s.status === "active" && !s.is_demo && !activeServiceSalonIds.has(s.id),
  );
  if (empty.length) {
    issues.push({
      key: "no-services",
      level: "info",
      title: `${empty.length} live salon${empty.length === 1 ? " has" : "s have"} no active services`,
      detail: `Customers can't book them: ${empty
        .slice(0, 3)
        .map((s) => s.name)
        .join(", ")}`,
    });
  }
  return issues;
}
