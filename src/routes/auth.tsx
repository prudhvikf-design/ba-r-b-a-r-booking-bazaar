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
  SMS_UNAVAILABLE,
  isNoAccountError,
  codeRequestError,
  codeVerifyError,
} from "@/lib/customer-auth";
import heroImg from "@/assets/hero-barber.jpg";

type Mode = "signin" | "signup" | "forgot";
type SignInMethod = "emailCode" | "phone" | "password";
type CodeTarget = { kind: "email" | "phone"; value: string };

const METHOD_LABEL: Record<SignInMethod, string> = {
  emailCode: "Email OTP",
  phone: "Mobile OTP",
  password: "Password",
};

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
          "Sign in or register with a one-time code sent to your email or Indian mobile number to book salon and barber appointments across India.",
      },
      { property: "og:title", content: "Customer sign in or register — BaRbaR" },
      {
        property: "og:description",
        content: "Use an email or mobile OTP to book and manage salon appointments across India.",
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
  const [method, setMethod] = useState<SignInMethod>("emailCode");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [codeTarget, setCodeTarget] = useState<CodeTarget | null>(null);
  const [otp, setOtp] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  // null while unknown; false when the backend has SMS sign-in switched off.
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
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    // While a code is being entered, the verify step decides where to go next
    // (phone registration must save its profile details first).
    if (!loading && user && !codeTarget) navigate({ to: target, replace: true });
  }, [user, loading, navigate, target, codeTarget]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const resetCode = () => {
    setCodeTarget(null);
    setOtp("");
    setOtpVerified(false);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setNotice(null);
    setSentTo(null);
    resetCode();
  };

  const changeMethod = (next: SignInMethod) => {
    setMethod(next);
    setErrors({});
    setNotice(null);
  };

  /** Sign-in found no account: move to Register with what was typed, instead of a dead end. */
  const offerRegistration = (kind: "email" | "phone", value: string) => {
    setMode("signup");
    resetCode();
    setNotice(
      `No account yet for ${value}. Add your details below to create one — we'll send a code to ${
        kind === "email" ? "this email" : "this number"
      }.`,
    );
  };

  const requestCode = async (kind: "email" | "phone") => {
    setErrors({});
    let value: string;
    let registration: { fullName: string; email: string; phone: string } | null = null;
    if (mode === "signup") {
      const parsed = customerRegistrationSchema.safeParse(form);
      if (!parsed.success) {
        setErrors(validationErrors(parsed.error));
        return;
      }
      registration = parsed.data;
      value = kind === "email" ? parsed.data.email : parsed.data.phone;
    } else if (kind === "email") {
      const parsed = customerEmailSchema.safeParse(form.email);
      if (!parsed.success) {
        setErrors({ email: parsed.error.issues[0]!.message });
        return;
      }
      value = parsed.data;
    } else {
      const parsed = indianPhoneSchema.safeParse(form.phone);
      if (!parsed.success) {
        setErrors({ phone: parsed.error.issues[0]!.message });
        return;
      }
      value = parsed.data;
    }
    if (kind === "phone" && smsEnabled === false) {
      toast.error(SMS_UNAVAILABLE);
      return;
    }
    setBusy(true);
    try {
      const data = registration
        ? {
            full_name: registration.fullName,
            email: registration.email,
            phone: registration.phone,
            terms_accepted: true,
          }
        : undefined;
      const { error } =
        kind === "email"
          ? await supabase.auth.signInWithOtp({
              email: value,
              options: {
                shouldCreateUser: !!registration,
                emailRedirectTo: `${window.location.origin}${target}`,
                ...(data ? { data } : {}),
              },
            })
          : await supabase.auth.signInWithOtp({
              phone: value,
              options: {
                shouldCreateUser: !!registration,
                channel: "sms",
                ...(data ? { data } : {}),
              },
            });
      if (error) throw error;
      setCodeTarget({ kind, value });
      setOtp("");
      setOtpVerified(false);
      setResendIn(60);
      setNotice(null);
      toast.success(kind === "email" ? "Code sent. Check your email." : "Code sent by SMS.");
    } catch (error) {
      const message = errorMessage(error);
      if (isNoAccountError(message) && !registration && (kind === "email" || smsEnabled === true)) {
        offerRegistration(kind, value);
      } else {
        toast.error(codeRequestError(kind, message));
      }
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});
    if (!codeTarget) return;
    if (!otpVerified && !/^\d{6}$/.test(otp)) {
      setErrors({ otp: "Enter the 6-digit code" });
      return;
    }
    setBusy(true);
    try {
      if (!otpVerified) {
        const { error } =
          codeTarget.kind === "email"
            ? await supabase.auth.verifyOtp({ email: codeTarget.value, token: otp, type: "email" })
            : await supabase.auth.verifyOtp({ phone: codeTarget.value, token: otp, type: "sms" });
        if (error) throw error;
        setOtpVerified(true);
      }
      if (mode === "signup" && codeTarget.kind === "phone") {
        // Email registrations save name, phone and consent when the account is created.
        const registration = customerRegistrationSchema.parse(form);
        const { error } = await supabase.rpc("complete_customer_registration", {
          _full_name: registration.fullName,
          _email: registration.email,
          _terms_accepted: registration.termsAccepted,
        });
        if (error) throw error;
      }
      resetCode();
      toast.success(mode === "signup" ? "Your account is ready." : "Welcome back!");
      await navigate({ to: target, replace: true });
    } catch (error) {
      toast.error(codeVerifyError(errorMessage(error)));
      setOtp("");
    } finally {
      setBusy(false);
    }
  };

  const onPasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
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

  const nameField = (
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
  );
  const emailField = (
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
  );
  const phoneField = (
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
  );
  const consentField = (
    <ConsentField
      checked={form.termsAccepted}
      onChange={(checked) => setForm({ ...form, termsAccepted: checked })}
      error={errors["termsAccepted"]}
      phone={method === "phone"}
    />
  );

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
          ) : codeTarget ? (
            <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
              {codeTarget.kind === "email" ? (
                <MailCheck className="size-9 text-primary" aria-hidden="true" />
              ) : (
                <MessageSquareText className="size-9 text-primary" aria-hidden="true" />
              )}
              <h1 className="mt-4 font-display text-3xl font-bold">Enter your code</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a 6-digit code to{" "}
                <span className="font-medium text-foreground">{codeTarget.value}</span>.
                {codeTarget.kind === "email" &&
                  " If the email shows a sign-in link instead, tapping it works too."}
              </p>
              <form onSubmit={verifyCode} className="mt-6 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="customer-otp">One-time code</Label>
                  <InputOTP
                    id="customer-otp"
                    aria-label="Six-digit code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    autoFocus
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
                    className="text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                    disabled={busy || otpVerified || resendIn > 0}
                    onClick={() => void requestCode(codeTarget.kind)}
                  >
                    {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                    disabled={busy || otpVerified}
                    onClick={resetCode}
                  >
                    {codeTarget.kind === "email" ? "Change email" : "Change number"}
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
                    className="mt-3 grid grid-cols-3 gap-2"
                  >
                    {(["emailCode", "phone", "password"] as const).map((item) => (
                      <button
                        key={item}
                        role="tab"
                        aria-selected={method === item}
                        onClick={() => changeMethod(item)}
                        className={`rounded-md border px-2 py-2 text-sm font-medium transition ${method === item ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                      >
                        {METHOD_LABEL[item]}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {notice && (
                <p
                  role="status"
                  className="mt-4 rounded-md border border-primary/40 bg-accent px-3 py-2 text-sm text-accent-foreground"
                >
                  {notice}
                </p>
              )}

              {mode !== "forgot" && method !== "password" ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestCode(method === "phone" ? "phone" : "email");
                  }}
                  noValidate
                  className="mt-6 space-y-4"
                >
                  {mode === "signup" && nameField}
                  {(mode === "signup" || method === "emailCode") && emailField}
                  {(mode === "signup" || method === "phone") && phoneField}
                  {mode === "signup" && consentField}
                  {method === "phone" && smsEnabled === false && (
                    <p
                      role="status"
                      className="rounded-md border border-border bg-muted/50 p-3 text-sm text-muted-foreground"
                    >
                      {SMS_UNAVAILABLE}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="hero"
                    size="lg"
                    className="w-full"
                    disabled={busy || (method === "phone" && smsEnabled === false)}
                  >
                    {busy
                      ? "Sending code…"
                      : method === "phone"
                        ? "Send code by SMS"
                        : "Send code to email"}
                  </Button>
                  {method === "phone" && smsEnabled === false && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      onClick={() => changeMethod("emailCode")}
                    >
                      Use email OTP instead
                    </Button>
                  )}
                </form>
              ) : (
                <form onSubmit={onPasswordSubmit} noValidate className="mt-6 space-y-4">
                  {mode === "signup" && nameField}
                  {emailField}
                  {mode === "signup" && phoneField}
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
                  {mode === "signup" && consentField}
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

              {mode !== "forgot" && (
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
