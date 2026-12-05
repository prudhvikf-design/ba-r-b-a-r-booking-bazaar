import { useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import type { ConfirmationResult } from "firebase/auth";
import { ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  confirmFirebaseSmsCode,
  firebasePhoneEnabled,
  sendFirebaseSmsCode,
} from "@/integrations/firebase/phone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListSkeleton } from "@/components/states";
import { useAppSettings } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { normalizeIndianPhone } from "@/lib/otp";
import { linkVerifiedPhone } from "@/lib/phone-auth.functions";

/** True when the account has a mobile number proven by OTP (set only by the server). */
export function usePhoneVerified(): { required: boolean; verified: boolean; loading: boolean } {
  const { user, loading, hasRole, rolesLoading } = useAuth();
  const staff = hasRole("salon_owner") || hasRole("admin");
  const { settings } = useAppSettings();
  const verified = typeof user?.app_metadata?.["phone_verified"] === "string";
  // On when Firebase SMS is configured and the backend dashboard switch is on.
  return { required: firebasePhoneEnabled && settings.features.requirePhoneOtp && !staff, verified, loading: loading || rolesLoading };
}

/**
 * Customers must sign in and verify their mobile number by OTP before they can browse
 * salons, prices and services. Salon owners and admins are not asked.
 */
export function PhoneGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { required, verified, loading } = usePhoneVerified();
  const location = useLocation();

  if (!firebasePhoneEnabled) return <>{children}</>;
  if (loading)
    return (
      <div className="container-page py-8">
        <ListSkeleton rows={3} />
      </div>
    );
  if (!user) {
    return (
      <GateCard
        title="Sign in to see salons near you"
        description="Verify your mobile number with a one-time code to browse salons, services and prices."
      >
        <Button asChild variant="hero" size="lg" className="w-full">
          <Link to="/auth" search={{ mode: "signin", redirect: location.href }}>
            Sign in with mobile OTP
          </Link>
        </Button>
      </GateCard>
    );
  }
  if (!required || verified) return <>{children}</>;
  return <VerifyPhoneCard />;
}

function GateCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="container-page flex justify-center py-12">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center">
        <ShieldCheck className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6 text-left">{children}</div>
      </div>
    </div>
  );
}

function VerifyPhoneCard() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmation = useRef<ConfirmationResult | null>(null);

  const send = async () => {
    setError("");
    const e164 = normalizeIndianPhone(phone);
    if (!e164) return setError("Enter a valid 10-digit Indian mobile number");
    setBusy(true);
    try {
      confirmation.current = await sendFirebaseSmsCode(e164, "gate-recaptcha");
      setSent(true);
      toast.success("Code sent. Check your SMS messages.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError("");
    if (!/^\d{6}$/.test(code.trim())) return setError("Enter the 6-digit code from the SMS");
    if (!confirmation.current) return setError("Request a new code first.");
    setBusy(true);
    try {
      const idToken = await confirmFirebaseSmsCode(confirmation.current, code.trim());
      await linkVerifiedPhone({ data: { idToken } });
      await supabase.auth.refreshSession(); // picks up the verified number
      toast.success("Mobile number verified.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <GateCard
      title="Verify your mobile number"
      description="One quick step: we text you a code. After that you can see nearby salons, services and prices."
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="gatePhone">Indian mobile number</Label>
          <Input
            id="gatePhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setSent(false);
            }}
          />
        </div>
        <div id="gate-recaptcha" />
        {sent && (
          <div className="space-y-1.5">
            <Label htmlFor="gateCode">6-digit code</Label>
            <Input
              id="gateCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <Button
          variant="hero"
          className="w-full"
          disabled={busy}
          onClick={() => void (sent ? verify() : send())}
        >
          <Smartphone /> {busy ? "Please wait…" : sent ? "Verify and continue" : "Send code"}
        </Button>
        {sent && (
          <Button
            variant="ghost"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setCode("");
            }}
          >
            Change number / resend code
          </Button>
        )}
      </div>
    </GateCard>
  );
}
