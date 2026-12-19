import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { MailCheck, MessageSquareText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { GoogleButton } from "@/components/google-button";
import { useAuth, safeRedirect } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import {
  customerEmailSchema,
  customerRegistrationSchema,
  emailSignupSchema,
  indianPhoneSchema,
  validationErrors,
} from "@/lib/customer-auth";
import heroImg from "@/assets/hero-barber.jpg";

type Mode = "signin" | "signup" | "forgot";
type SignInMethod = "email" | "phone";

export const Route = createFileRoute("/auth")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { mode?: "signin" | "signup" | undefined; redirect?: string | undefined } => ({
    mode: s["mode"] === "signup" ? "signup" : s["mode"] === "signin" ? "signin" : undefined,
    redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Customer sign in or register — BaRbaR" },
      {
        name: "description",
        content:
          "Sign in with an Indian mobile number and SMS code, or use email, to book salon and barber appointments across India.",
      },
      { property: "og:title", content: "Customer sign in or register — BaRbaR" },
      {
        property: "og:description",
        content: "Use mobile OTP or email to book and manage salon appointments across India.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>(search.mode ?? "signin");
  const [method, setMethod] = useState<SignInMethod>("email");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [otpPhone, setOtpPhone] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  // null while unknown; false when the backend has phone sign-in switched off.
  const [smsEnabled, setSmsEnabled] = useState<boolean | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    termsAccepted: false,
  });
  const target = safeRedirect(search.redirect) ?? "/home";

  useEffect(() => {
    if (search.mode) setMode(search.mode);
  }, [search.mode]);

  useEffect(() => {
    let cancelled = false;
    void isPhoneSignInEnabled().then((enabled) => {
      if (!cancelled) setSmsEnabled(enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Phone registration must save its validated profile details before leaving this page.
    if (!loading && user && !otpPhone) navigate({ to: target, replace: true });
  }, [user, loading, navigate, target, otpPhone]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const changeMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setSentTo(null);
    setOtpPhone(null);
    setOtp("");
    setOtpVerified(false);
  };

  const requestPhoneCode = async () => {
    setErrors({});
    let phone: string;
    let registration: { fullName: string; email: string } | null = null;
    if (mode === "signup") {
      const parsed = customerRegistrationSchema.safeParse(form);
      if (!parsed.success) {
        setErrors(validationErrors(parsed.error));
        return;
      }
      phone = parsed.data.phone;
      registration = parsed.data;
    } else {
      const parsed = indianPhoneSchema.safeParse(form.phone);
      if (!parsed.success) {
        setErrors({ phone: parsed.error.issues[0]!.message });
        return;
      }
      phone = parsed.data;
    }
    setBusy(true);
    try {
      const options = registration
        ? {
            shouldCreateUser: true,
            channel: "sms" as const,
            data: {
              full_name: registration.fullName,
              email: registration.email,
              phone,
              terms_accepted: true,
            },
          }
        : { shouldCreateUser: false, channel: "sms" as const };
      const { error } = await supabase.auth.signInWithOtp({ phone, options });
      if (error) throw error;
      setOtpPhone(phone);
      setOtp("");
      setOtpVerified(false);
      toast.success("Your authentication provider sent an SMS code.");
    } catch (error) {
      toast.error(phoneAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const verifyPhoneCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});
    if (!otpPhone) return;
    if (!otpVerified && !/^\d{6}$/.test(otp)) {
      setErrors({ otp: "Enter the 6-digit code from the SMS" });
      return;
    }
    setBusy(true);
    try {
      if (!otpVerified) {
        const { error } = await supabase.auth.verifyOtp({
          phone: otpPhone,
          token: otp,
          type: "sms",
        });
        if (error) throw error;
        setOtpVerified(true);
      }
      if (mode === "signup") {
        const registration = customerRegistrationSchema.parse(form);
        const { error } = await supabase.rpc("complete_customer_registration", {
          _full_name: registration.fullName,
          _email: registration.email,
          _terms_accepted: registration.termsAccepted,
        });
        if (error) throw error;
      }
      setOtp("");
      setOtpPhone(null);
      toast.success(mode === "signup" ? "Your customer account is ready." : "Welcome back!");
      await navigate({ to: target, replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      setOtp("");
    }
  };

  const onEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      if (mode === "signin") {
        const email = customerEmailSchema.safeParse(form.email);
        if (!email.success) {
          setErrors({ email: email.error.issues[0]!.message });
          return;
        }
        if (!form.password) {
          setErrors({ password: "Enter your password" });
          return;
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: email.data,
          password: form.password,
        });
        if (error) throw error;
        toast.success("Welcome back!");
      } else if (mode === "signup") {
        const parsed = emailSignupSchema.safeParse(form);
        if (!parsed.success) {
          setErrors(validationErrors(parsed.error));
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: parsed.data.fullName,
              phone: parsed.data.phone,
              terms_accepted: parsed.data.termsAccepted,
            },
          },
        });
        if (error) throw error;
        if (!data.session) setSentTo(parsed.data.email);
      } else {
        const email = customerEmailSchema.safeParse(form.email);
        if (!email.success) {
          setErrors({ email: email.error.issues[0]!.message });
          return;
        }
        const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSentTo(email.data);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="relative hidden lg:block">
        <img
          src={heroImg}
          alt=""
          className="absolute inset-0 size-full object-cover"
          width={1600}
          height={1008}
        />
        <div className="absolute inset-0 bg-hero-fade" />
        <div className="absolute bottom-10 left-10 right-10">
          <p className="font-display text-4xl font-bold leading-tight">
            Your next great cut is a few taps away.
          </p>
          <p className="mt-2 text-muted-foreground">
            Book trusted salons and barbers across India.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md animate-rise">
          {sentTo ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center">
              <MailCheck className="mx-auto size-10 text-primary" aria-hidden="true" />
              <h1 className="mt-4 font-display text-3xl font-bold">Check your email</h1>
              <p className="mt-2 text-muted-foreground">
                We sent a link to <span className="font-semibold text-foreground">{sentTo}</span>.{" "}
                {mode === "forgot"
                  ? "Open it to set a new password."
                  : "Confirm your email to finish creating your account."}
              </p>
              <Button variant="outline" className="mt-6" onClick={() => changeMode("signin")}>
                Back to sign in
              </Button>
            </div>
          ) : otpPhone ? (
            <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
              <MessageSquareText className="size-9 text-primary" aria-hidden="true" />
              <h1 className="mt-4 font-display text-3xl font-bold">Enter SMS code</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Enter the 6-digit code sent to{" "}
                <span className="font-medium text-foreground">{otpPhone}</span>. Codes expire and
                are never stored by BaRbaR.
              </p>
              <form onSubmit={verifyPhoneCode} className="mt-6 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="customer-otp">One-time password</Label>
                  <InputOTP
                    id="customer-otp"
                    aria-label="Six-digit SMS code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(value) => setOtp(value.replace(/\D/g, "").slice(0, 6))}
                    disabled={busy || otpVerified}
                    containerClassName="justify-between"
                  >
                    <InputOTPGroup className="w-full justify-between gap-1">
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="size-11 rounded-md border text-lg sm:size-12"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  {errors["otp"] && (
                    <p role="alert" className="text-sm text-destructive">
                      {errors["otp"]}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  variant="hero"
                  size="lg"
                  className="w-full"
                  disabled={busy || (!otpVerified && otp.length !== 6)}
                >
                  {busy
                    ? "Please wait…"
                    : otpVerified
                      ? "Finish registration"
                      : mode === "signup"
                        ? "Verify & create account"
                        : "Verify & sign in"}
                </Button>
                <div className="flex flex-wrap justify-between gap-3 text-sm">
                  <button
                    type="button"
                    className="text-primary hover:underline disabled:opacity-50"
                    disabled={busy || otpVerified}
                    onClick={() => void requestPhoneCode()}
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                    disabled={busy || otpVerified}
                    onClick={() => changeMode(mode)}
                  >
                    Change number
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              <h1 className="font-display text-4xl font-bold">
                {mode === "signup"
                  ? "Create your account"
                  : mode === "forgot"
                    ? "Reset password"
                    : "Welcome back"}
              </h1>
              <p className="mt-2 text-muted-foreground">
                {mode === "signup"
                  ? "Register with your contact details to book and manage appointments."
                  : mode === "forgot"
                    ? "Enter your email and we'll send you a reset link."
                    : "Sign in to book and manage your appointments."}
              </p>
              {target.startsWith("/admin") && (
                <p className="mt-3 rounded-md border border-primary/40 bg-accent px-3 py-2 text-sm text-accent-foreground">
                  Administrator?{" "}
                  <Link to="/admin/login" className="font-semibold text-primary hover:underline">
                    Use the admin sign in
                  </Link>
                </p>
              )}

              {mode !== "forgot" && (
                <>
                  <div
                    role="tablist"
                    aria-label="Account"
                    className="mt-6 grid grid-cols-2 rounded-lg border border-border bg-muted p-1"
                  >
                    {(["signin", "signup"] as const).map((item) => (
                      <button
                        key={item}
                        role="tab"
                        aria-selected={mode === item}
                        onClick={() => changeMode(item)}
                        className={`rounded-md py-2 text-sm font-medium transition ${mode === item ? "bg-background text-foreground shadow" : "text-muted-foreground"}`}
                      >
                        {item === "signin" ? "Sign in" : "Register"}
                      </button>
                    ))}
                  </div>
                  <div
                    role="tablist"
                    aria-label="Sign-in method"
                    className="mt-3 grid grid-cols-2 gap-2"
                  >
                    {(["email", "phone"] as const).map((item) => (
                      <button
                        key={item}
                        role="tab"
                        aria-selected={method === item}
                        onClick={() => {
                          setMethod(item);
                          setErrors({});
                        }}
                        className={`rounded-md border px-3 py-2 text-sm font-medium transition ${method === item ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                      >
                        {item === "email" ? "Email" : "Mobile (OTP)"}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {method === "phone" && mode !== "forgot" ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestPhoneCode();
                  }}
                  noValidate
                  className="mt-6 space-y-4"
                >
                  {mode === "signup" && (
                    <>
                      <Field id="fullName" label="Full name" error={errors["fullName"]}>
                        <Input
                          id="fullName"
                          autoComplete="name"
                          maxLength={100}
                          value={form.fullName}
                          onChange={set("fullName")}
                          placeholder="Aarav Sharma"
                        />
                      </Field>
                      <Field id="email" label="Email address" error={errors["email"]}>
                        <Input
                          id="email"
                          type="email"
                          autoComplete="email"
                          maxLength={255}
                          value={form.email}
                          onChange={set("email")}
                          placeholder="you@example.com"
                        />
                      </Field>
                    </>
                  )}
                  <Field id="phone" label="Indian mobile number" error={errors["phone"]}>
                    <Input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={20}
                      value={form.phone}
                      onChange={set("phone")}
                      placeholder="+91 98765 43210"
                    />
                  </Field>
                  {mode === "signup" && (
                    <ConsentField
                      checked={form.termsAccepted}
                      onChange={(checked) => setForm({ ...form, termsAccepted: checked })}
                      error={errors["termsAccepted"]}
                      phone
                    />
                  )}
                  {smsEnabled === false && (
                    <p
                      role="status"
                      className="rounded-md border border-border bg-muted/50 p-3 text-sm text-muted-foreground"
                    >
                      Mobile OTP sign-in is coming soon. Please use email for now.
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="hero"
                    size="lg"
                    className="w-full"
                    disabled={busy || smsEnabled === false}
                  >
                    {busy ? "Requesting code…" : "Send SMS code"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setMethod("email");
                      setErrors({});
                    }}
                  >
                    Use email instead
                  </Button>
                </form>
              ) : (
                <form onSubmit={onEmailSubmit} noValidate className="mt-6 space-y-4">
                  {mode === "signup" && (
                    <Field id="fullName" label="Full name" error={errors["fullName"]}>
                      <Input
                        id="fullName"
                        autoComplete="name"
                        maxLength={100}
                        value={form.fullName}
                        onChange={set("fullName")}
                        placeholder="Aarav Sharma"
                      />
                    </Field>
                  )}
                  <Field id="email" label="Email" error={errors["email"]}>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      maxLength={255}
                      value={form.email}
                      onChange={set("email")}
                      placeholder="you@example.com"
                    />
                  </Field>
                  {mode === "signup" && (
                    <Field id="phone" label="Indian mobile number" error={errors["phone"]}>
                      <Input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={20}
                        value={form.phone}
                        onChange={set("phone")}
                        placeholder="+91 98765 43210"
                      />
                    </Field>
                  )}
                  {mode !== "forgot" && (
                    <Field id="password" label="Password" error={errors["password"]}>
                      <Input
                        id="password"
                        type="password"
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        maxLength={72}
                        value={form.password}
                        onChange={set("password")}
                      />
                    </Field>
                  )}
                  {mode === "signup" && (
                    <ConsentField
                      checked={form.termsAccepted}
                      onChange={(checked) => setForm({ ...form, termsAccepted: checked })}
                      error={errors["termsAccepted"]}
                    />
                  )}
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => changeMode("forgot")}
                      className="text-sm text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                  <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
                    {busy
                      ? "Please wait…"
                      : mode === "signup"
                        ? "Create account"
                        : mode === "forgot"
                          ? "Send reset link"
                          : "Sign in"}
                  </Button>
                  {mode === "forgot" && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      onClick={() => changeMode("signin")}
                    >
                      Back to sign in
                    </Button>
                  )}
                </form>
              )}

              {mode !== "forgot" && method === "email" && (
                <>
                  <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
                    <span className="h-px flex-1 bg-border" /> or{" "}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <GoogleButton />
                </>
              )}
              <p className="mt-6 text-center text-xs text-muted-foreground">
                Salon owners keep their existing email access and salon permissions.{" "}
                <Link to="/salons" className="text-primary hover:underline">
                  Browse salons
                </Link>{" "}
                without an account.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Reads the auth server's public settings to see whether phone (SMS) sign-in is switched on. */
async function isPhoneSignInEnabled(): Promise<boolean | null> {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    if (!res.ok) return null;
    const settings = (await res.json()) as { external?: { phone?: boolean } };
    return settings.external?.phone === true;
  } catch {
    return null;
  }
}

function phoneAuthError(error: unknown): string {
  const message = errorMessage(error);
  if (
    /unsupported provider|phone.*(disabled|not enabled)|provider.*(disabled|not enabled)/i.test(
      message,
    )
  ) {
    return "SMS sign-in is not configured yet. Please use email sign-in instead.";
  }
  if (/signups not allowed|shouldCreateUser/i.test(message)) {
    return "No customer account was found for this number. Choose Register first.";
  }
  return message;
}

function ConsentField({
  checked,
  onChange,
  error,
  phone = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | undefined;
  phone?: boolean;
}) {
  return (
    <div>
      <div className="flex items-start gap-3 rounded-md border border-border p-3">
        <Checkbox
          id="termsAccepted"
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-describedby={error ? "terms-error" : undefined}
        />
        <Label
          htmlFor="termsAccepted"
          className="text-xs font-normal leading-5 text-muted-foreground"
        >
          I agree to BaRbaR's booking terms and privacy notice, and consent to account-related
          messages{phone ? ", including one-time SMS login codes" : ""}. OTP codes are used only for
          sign-in and are never stored.
        </Label>
      </div>
      {error && (
        <p id="terms-error" role="alert" className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
