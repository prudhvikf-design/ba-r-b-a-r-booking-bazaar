import { useState, type FormEvent } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/errors";
import { verifyAdminAccess } from "@/lib/admin.functions";
import { loginEmailFor } from "@/lib/customer-auth";

export const Route = createFileRoute("/admin/login")({
  ssr: false,
  beforeLoad: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const result = await verifyAdminAccess().catch(() => ({ isAdmin: false }));
    if (result.isAdmin) throw redirect({ to: "/admin" });
  },
  head: () => ({
    meta: [
      { title: "Admin sign in — BaRbaR" },
      { name: "description", content: "Secure administrator sign in for BaRbaR Booking Bazaar." },
      { property: "og:title", content: "Admin sign in — BaRbaR" },
      { property: "og:description", content: "Restricted sign in for BaRbaR administrators." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Private password setup: the owner receives a one-time link by email and chooses
  // a new password themselves. No password is ever stored in code or chat.
  const sendSetupLink = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast.error("Enter your admin email first.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      // Same message whether or not the account exists, so emails cannot be probed.
      setResetSent(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = loginEmailFor(email);
    if (!normalizedEmail || !password) {
      toast.error("Enter your admin mobile number (or email) and password.");
      return;
    }

    setBusy(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (authError) throw authError;
      if (!authData.user) throw new Error("Sign in could not be completed.");

      // Verify the role on the server against the database; never trust a client-side role value.
      const { isAdmin } = await verifyAdminAccess();
      if (!isAdmin) {
        await supabase.auth.signOut();
        throw new Error("This account does not have administrator access.");
      }

      toast.success("Admin access verified.");
      await navigate({ to: "/admin", replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  return (
    <main className="relative isolate flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-[oklch(0.16_0.05_255)] px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 -z-10 size-96 rounded-full bg-sky-500/25 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 -z-10 size-96 rounded-full bg-indigo-500/25 blur-3xl" />
      <section className="w-full max-w-md overflow-hidden rounded-[2rem] bg-card shadow-2xl shadow-black/50">
        <div className="relative bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800 px-7 pb-8 pt-7 text-white sm:px-9">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <ShieldCheck className="size-7" aria-hidden="true" />
          </div>
          <p className="mt-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-white/85">
            <span className="size-2 rounded-full bg-emerald-300" aria-hidden="true" />
            BaRbaR · Restricted area
          </p>
          <h1 className="mt-2 font-display text-4xl font-black tracking-tight">Admin sign in</h1>
          <p className="mt-2 text-sm font-medium text-white/85">
            Only administrator accounts can open the control room. Customer and salon-owner accounts
            cannot access it.
          </p>
        </div>
        <div className="p-7 sm:p-9">

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="admin-email" className="font-semibold">Mobile number or email</Label>
            <Input
              id="admin-email"
              type="text"
              autoComplete="username"
              required
              maxLength={255}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="98765 43210"
              className="h-12 text-base"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-password" className="font-semibold">Password</Label>
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={72}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className="h-12 text-base"
            />
          </div>
          <Button type="submit" variant="hero" size="xl" className="w-full text-base font-bold" disabled={busy}>
            {busy ? "Verifying access…" : "Sign in as admin"}
          </Button>
        </form>

        <div className="mt-4 text-center text-sm">
          {resetSent ? (
            <p role="status" className="text-muted-foreground">
              If this email belongs to an account, a private link to set a new password is on its
              way. Open it on this device.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void sendSetupLink()}
              disabled={busy}
              className="font-medium text-primary hover:underline disabled:opacity-50"
            >
              First time, or forgot your password? Email me a setup link
            </button>
          )}
        </div>

        <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          Not an administrator?{" "}
          <Link to="/auth" className="font-medium text-primary hover:underline">
            Customer sign in
          </Link>
        </div>
        </div>
      </section>
    </main>
  );
}
