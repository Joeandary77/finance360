"use client";

import ThemeToggle from "@/components/ThemeToggle";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Receipt,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
} from "lucide-react";

export default function AuthCard() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function switchMode(signUpMode: boolean) {
    setIsSignUp(signUpMode);
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (isSignUp) {
      const { error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: cleanName
          ? {
              data: {
                full_name: cleanName,
              },
            }
          : undefined,
      });

      if (signUpError) {
        setError(signUpError.message);
      } else {
        setNotice("Account created! You can now sign in to your workspace.");
        setIsSignUp(false);
        setPassword("");
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (signInError) {
        setError(signInError.message);
      }
    }

    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-f360-bg text-f360-text flex flex-col justify-center px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-3xl border border-f360-border bg-f360-panel shadow-2xl lg:grid lg:grid-cols-12">
        {/* Left Brand Showcase (Desktop) */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between relative overflow-hidden bg-slate-950 p-8 text-white border-r border-f360-border/60">
          <img
            src="/images/banner-horizon.svg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/50 to-slate-950/85"
          />

          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/40 font-bold text-emerald-300 backdrop-blur-xs">
              360
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">
                Finance360
              </p>
              <p className="text-xs text-slate-200/80">
                Personal Finance Co-Pilot
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-5 my-8">
            <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white">
              Clarity across every account, receipt, and savings goal.
            </h2>

            <ul className="space-y-3.5 text-xs text-slate-100">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/25 text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    Natural-Language Co-Pilot
                  </p>
                  <p className="text-slate-200/80 mt-0.5">
                    Log expenses, check budget pace, and query spending in plain English.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/25 text-emerald-300">
                  <Receipt className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    Instant Receipt Scanning
                  </p>
                  <p className="text-slate-200/80 mt-0.5">
                    Turn paper or digital receipts into categorized ledger entries.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/25 text-emerald-300">
                  <Target className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="font-semibold text-white">
                    Budgets & Goal Milestones
                  </p>
                  <p className="text-slate-200/80 mt-0.5">
                    Track category limits and savings targets with real-time progress.
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="relative z-10 flex items-center gap-2 text-[11px] text-slate-200/90 border-t border-white/15 pt-4">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>Isolated per-user data with Row-Level Security</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 lg:hidden">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 font-bold text-f360-green text-sm">
                  360
                </span>
                <div>
                  <p className="text-sm font-semibold text-f360-text leading-none">
                    Finance360
                  </p>
                  <p className="text-[11px] text-f360-muted mt-1">
                    Personal Finance Co-Pilot
                  </p>
                </div>
              </div>

              <div className="hidden lg:flex items-center gap-2 text-xs font-medium text-f360-muted">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{isSignUp ? "New workspace setup" : "Welcome back"}</span>
              </div>

              <ThemeToggle />
            </div>

            {/* Segmented Mode Tabs */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 rounded-2xl border border-f360-border bg-f360-bg p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isSignUp}
                onClick={() => switchMode(false)}
                className={`min-h-9 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  !isSignUp
                    ? "bg-f360-panel text-f360-text shadow-xs border border-f360-border/80"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSignUp}
                onClick={() => switchMode(true)}
                className={`min-h-9 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isSignUp
                    ? "bg-f360-panel text-f360-text shadow-xs border border-f360-border/80"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Heading */}
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-f360-text">
                {isSignUp
                  ? "Create your Finance360 account"
                  : "Sign in to your workspace"}
              </h1>
              <p className="text-xs sm:text-sm text-f360-muted">
                {isSignUp
                  ? "Set up your private financial ledger and AI co-pilot in seconds."
                  : "Enter your credentials to access your budgets, activity, and goals."}
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignUp && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-fullname"
                    className="text-xs font-medium text-f360-secondary"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserRound className="h-4 w-4 text-f360-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-fullname"
                      type="text"
                      maxLength={80}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="min-h-11 w-full rounded-xl bg-f360-bg border border-f360-input-border/80 pl-10 pr-3.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-xs font-medium text-f360-secondary"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-f360-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-11 w-full rounded-xl bg-f360-bg border border-f360-input-border/80 pl-10 pr-3.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-medium text-f360-secondary"
                  >
                    Password
                  </label>
                  {isSignUp && (
                    <span className="text-[11px] text-f360-muted">
                      At least 6 characters
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-f360-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="min-h-11 w-full rounded-xl bg-f360-bg border border-f360-input-border/80 pl-10 pr-10 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-f360-muted hover:text-f360-text transition cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-f360-red"
                >
                  {error}
                </p>
              )}

              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-f360-green"
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 text-sm font-semibold text-white shadow-sm transition cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Please wait...
                  </>
                ) : (
                  <>
                    <span>{isSignUp ? "Create Account" : "Sign In"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-f360-border/70 pt-4 text-xs text-f360-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-f360-green" />
              Encrypted & RLS isolated
            </span>
            <button
              type="button"
              onClick={() => switchMode(!isSignUp)}
              className="font-medium text-f360-green hover:underline cursor-pointer"
            >
              {isSignUp
                ? "Already have an account? Sign in"
                : "New here? Create an account"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
