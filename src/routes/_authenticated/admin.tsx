import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  Activity,
  BadgeCheck,
  BarChart3,
  ClipboardList,
  History,
  CalendarDays,
  IndianRupee,
  Tags,
  LayoutDashboard,
  Scissors,
  Shield,
  Store,
  Users,
  UserRound,
  UserPlus,
} from "lucide-react";
import { verifyAdminAccess } from "@/lib/admin.functions";
import { AdminCategories } from "@/components/admin/admin-manage";
import { AdminReports } from "@/components/admin/admin-reports";
import { AdminProspects } from "@/components/admin/admin-prospects";
import {
  AdminActivity,
  AdminApprovals,
  AdminAuditLog,
  AdminDailyReports,
} from "@/components/admin/admin-extra";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AdminBookings,
  AdminCommission,
  AdminOverview,
  AdminSalons,
  AdminServices,
  AdminUsers,
  AdminStaff,
} from "@/components/admin/admin-panels";

export const Route = createFileRoute("/_authenticated/admin")({
  ssr: false,
  beforeLoad: async () => {
    // Server-side check: the bearer token is validated and the admin role is read
    // from the database. Every admin action is also enforced in the database.
    const result = await verifyAdminAccess().catch(() => ({ isAdmin: false }));
    if (!result.isAdmin) throw redirect({ to: "/admin/login" });
  },
  head: () => ({
    meta: [
      { title: "Admin — BaRbaR" },
      {
        name: "description",
        content: "BaRbaR administration: users, salons, services, bookings and commission.",
      },
      { property: "og:title", content: "Admin — BaRbaR" },
      { property: "og:description", content: "BaRbaR administration dashboard." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const TABS = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "approvals", label: "Approvals", icon: BadgeCheck },
  { value: "reports", label: "Reports", icon: BarChart3 },
  { value: "daily", label: "Daily reports", icon: ClipboardList },
  { value: "activity", label: "Activity", icon: Activity },
  { value: "salons", label: "Salons", icon: Store },
  { value: "invite", label: "Invite list", icon: UserPlus },
  { value: "users", label: "Customers", icon: Users },
  { value: "staff", label: "Barbers", icon: UserRound },
  { value: "services", label: "Services", icon: Scissors },
  { value: "categories", label: "Categories", icon: Tags },
  { value: "bookings", label: "Bookings", icon: CalendarDays },
  { value: "commission", label: "Commission", icon: IndianRupee },
  { value: "audit", label: "Audit log", icon: History },
] as const;

type TabValue = (typeof TABS)[number]["value"];

function AdminPage() {
  const [tab, setTab] = useState<TabValue>("overview");
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return (
    <div className="container-page py-6 sm:py-10">
      <header className="relative overflow-hidden rounded-3xl bg-[oklch(0.16_0.05_255)] px-6 py-7 text-white shadow-xl sm:px-10 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-sky-500/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-24 size-56 rounded-full bg-indigo-500/25 blur-3xl"
        />
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-sky-300">
          <Shield className="size-3.5" aria-hidden="true" /> BaRbaR admin
        </p>
        <h1 className="mt-2 font-display text-3xl font-black tracking-tight sm:text-5xl">
          Control <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">room</span>
        </h1>
        <p className="mt-2 text-sm font-semibold text-white/85">{today}</p>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="mt-6">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <TabsList className="inline-flex h-auto w-max gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-card">
            {TABS.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="gap-1.5 rounded-xl px-3.5 py-2 text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                <t.icon className="size-4" aria-hidden="true" /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className="mt-6">
          <TabsContent value="overview">
            <AdminOverview onGo={(v) => setTab(v as TabValue)} />
          </TabsContent>
          <TabsContent value="approvals">
            <AdminApprovals />
          </TabsContent>
          <TabsContent value="daily">
            <AdminDailyReports />
          </TabsContent>
          <TabsContent value="activity">
            <AdminActivity />
          </TabsContent>
          <TabsContent value="audit">
            <AdminAuditLog />
          </TabsContent>
          <TabsContent value="reports">
            <AdminReports />
          </TabsContent>
          <TabsContent value="users">
            <AdminUsers />
          </TabsContent>
          <TabsContent value="invite">
            <AdminProspects />
          </TabsContent>
          <TabsContent value="salons">
            <AdminSalons />
          </TabsContent>
          <TabsContent value="services">
            <AdminServices />
          </TabsContent>
          <TabsContent value="staff">
            <AdminStaff />
          </TabsContent>
          <TabsContent value="categories">
            <AdminCategories />
          </TabsContent>
          <TabsContent value="bookings">
            <AdminBookings />
          </TabsContent>
          <TabsContent value="commission">
            <AdminCommission />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
