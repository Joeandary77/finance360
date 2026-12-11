"use client";

import ThemeToggle from "@/components/ThemeToggle";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Lock, Mail, Sparkles } from "lucide-react";

export default function AuthCard() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const { error } = isSignUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setMessage(error.message);
    } else if (isSignUp) {
      setMessage("Account created! You can now sign in.");
      setIsSignUp(false);
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-f360-bg text-f360-text flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl bg-f360-panel border border-f360-border/90 p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-f360-green font-bold">
            360
          </div>
          <div>
            <h1 className="text-lg font-semibold text-f360-text">Finance360</h1>
            <p className="text-xs text-f360-muted">AI Personal Finance Workspace</p>
          </div>
        </div>

        <div className="flex justify-end">
          <ThemeToggle />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-f360-text">
            {isSignUp ? "Create your workspace" : "Sign in to your workspace"}
          </h2>
          <p className="text-xs text-f360-muted">
            Row-level isolated financial tracking, receipt OCR, and multi-agent AI.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-f360-secondary">Email</label>
            <div className="relative">
              <Mail className="h-4 w-4 text-f360-muted absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-f360-bg border border-f360-input-border/80 pl-10 pr-3.5 py-2.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-f360-secondary">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-f360-muted absolute left-3.5 top-3" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl bg-f360-bg border border-f360-input-border/80 pl-10 pr-3.5 py-2.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {message && (
            <p className="text-xs rounded-xl bg-violet-500/10 border border-violet-500/30 text-f360-purple px-3 py-2">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 py-2.5 text-sm font-semibold text-slate-950 transition"
          >
            {loading ? "Please wait..." : isSignUp ? "Create Account" : "Sign In"}
          </button>
        </form>

        <div className="flex items-center justify-between pt-2 border-t border-f360-border/80 text-xs">
          <span className="text-f360-muted flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-f360-purple" />
            100% Free-Tier Stack
          </span>
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setMessage(null);
            }}
            className="text-f360-green hover:text-f360-green font-medium"
          >
            {isSignUp ? "Have an account? Sign in" : "Need an account? Sign up"}
          </button>
        </div>
      </div>
    </div>
  );
}
