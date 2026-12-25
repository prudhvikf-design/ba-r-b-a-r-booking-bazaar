import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, safeRedirect } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import {
  loginEmailFor,
  phoneLoginEmail,
  simpleRegistrationSchema,
  validationErrors,
} from "@/lib/customer-auth";
import heroImg from "@/assets/hero-barber.jpg";

type Mode = "signin" | "signup";

export const Route = createFileRoute("/auth")({
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    mode?: "signin" | "signup" | undefined;
    as?: "owner" | undefined;
    redirect?: string | undefined;
  } => ({
    mode: s["mode"] === "signup" ? "signup" : s["mode"] === "signin" ? "signin" : undefined,
    as: s["as"] === "owner" ? "owner" : undefined,
    redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in or register — BaRbaR" },
      {
        name: "description",
        content:
          "Register with your name, mobile number and a password to book salon and barber appointments.",
      },
      { property: "og:title", content: "Sign in or register — BaRbaR" },
      {
        property: "og:description",
        content: "Register with your mobile number to book and manage salon appointments.",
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
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ fullName: "", phone: "", username: "", password: "" });
  const [accountType, setAccountType] = useState<"customer" | "salon_owner">(
    search.as === "owner" ? "salon_owner" : "customer",
  );
  const target = safeRedirect(search.redirect) ?? "/home";

  useEffect(() => {
    if (search.mode) setMode(search.mode);
  }, [search.mode]);

  useEffect(() => {
    if (!loading && user) navigate({ to: target, replace: true });
  }, [user, loading, navigate, target]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const changeMode = (next: Mode) => {
    setMode(next);
    setErrors({});
  };

  const register = async () => {
    const parsed = simpleRegistrationSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(validationErrors(parsed.error));
      return;
    }
    const email = phoneLoginEmail(parsed.data.phone)!;
    const { data, error } = await supabase.auth.signUp({
      email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          phone: parsed.data.phone,
          account_type: accountType,
        },
      },
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already registered") || msg.includes("already exists")) {
        setErrors({ phone: "This mobile number already has an account. Please sign in." });
        return;
      }
      throw error;
    }
    if (!data.session) {
      // Mobile accounts are confirmed by the database, so sign straight in.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: parsed.data.password,
      });
      if (signInError) {
        toast.error("Account created. Please sign in with your mobile number and password.");
        changeMode("signin");
        setForm((current) => ({ ...current, username: parsed.data.phone }));
        return;
      }
    }
    toast.success("Welcome to BaRbaR!");
  };

  const signIn = async () => {
    const email = loginEmailFor(form.username);
    if (!email) {
      setErrors({ username: "Enter your registered mobile number" });
      return;
    }
    if (!form.password) {
      setErrors({ password: "Enter your password" });
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password: form.password });
    if (error) {
      if (error.message.toLowerCase().includes("invalid login")) {
        setErrors({ password: "Mobile number or password is incorrect" });
        return;
      }
      throw error;
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      if (mode === "signup") await register();
      else await signIn();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate grid min-h-[calc(100vh-4rem)] overflow-hidden bg-[oklch(0.16_0.05_255)] lg:grid-cols-2">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 size-96 rounded-full bg-sky-500/25 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-10 -z-10 size-96 rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="relative hidden lg:block">
        <img
          src={heroImg}
          alt=""
          className="absolute inset-0 size-full object-cover"
          width={1600}
          height={1008}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[oklch(0.14_0.05_255)] via-[oklch(0.16_0.05_255/0.6)] to-transparent" />
        <div className="absolute bottom-12 left-10 right-10 text-white">
          <p className="font-display text-5xl font-black leading-tight tracking-tight">
            Your next great cut is{" "}
            <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent">
              a few taps away.
            </span>
          </p>
          <p className="mt-3 text-lg font-semibold text-white/85">
            Book trusted salons and barbers across India.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md animate-rise overflow-hidden rounded-[2rem] bg-card shadow-2xl shadow-black/50">
          <div className="bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800 px-7 pb-7 pt-7 text-white sm:px-9">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-white/85">
            <span className="size-2 rounded-full bg-emerald-300" aria-hidden="true" />
            BaRbaR
          </p>
          <h1 className="mt-2 font-display text-4xl font-black tracking-tight">
            {mode === "signup" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 font-medium text-white/85">
            {mode === "signup"
              ? "Register with your name, mobile number and a password."
              : "Sign in with your mobile number and password."}
          </p>
          </div>
          <div className="px-7 pb-8 pt-6 sm:px-9">

          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1"
            role="tablist"
            aria-label="Account"
          >
            {(["signup", "signin"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => changeMode(m)}
                className={`rounded-lg py-2.5 text-sm font-bold transition ${
                  mode === m ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"
                }`}
              >
                {m === "signup" ? "Register" : "Sign in"}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            {mode === "signup" ? (
              <>
                <div className="space-y-1.5">
                  <Label>I am a</Label>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
                    {(
                      [
                        ["customer", "Customer"],
                        ["salon_owner", "Salon owner"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={accountType === value}
                        onClick={() => setAccountType(value)}
                        className={`rounded-lg border py-2.5 text-sm font-medium transition ${
                          accountType === value
                            ? "border-primary bg-accent text-primary"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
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
                <Field id="phone" label="Mobile number" error={errors["phone"]}>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={20}
                    value={form.phone}
                    onChange={set("phone")}
                    placeholder="98765 43210"
                  />
                </Field>
              </>
            ) : (
              <Field id="username" label="Mobile number" error={errors["username"]}>
                <Input
                  id="username"
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  maxLength={255}
                  value={form.username}
                  onChange={set("username")}
                  placeholder="98765 43210"
                />
              </Field>
            )}
            <Field id="password" label="Password" error={errors["password"]}>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                maxLength={72}
                value={form.password}
                onChange={set("password")}
                placeholder={mode === "signup" ? "At least 6 characters" : "Your password"}
              />
            </Field>
            <Button type="submit" variant="hero" size="xl" className="w-full text-base font-bold" disabled={busy}>
              {busy ? "Please wait…" : mode === "signup" ? "Register" : "Sign in"}
            </Button>
          </form>
          </div>
        </div>
      </div>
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
