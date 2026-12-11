"use client";

import { useState } from "react";
import { ArrowLeft, UserRound, Mail, LogOut, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

interface ProfilePanelProps {
  user: User;
  onBack: () => void;
  onSignedOut: () => void;
}

export default function ProfilePanel({
  user,
  onBack,
  onSignedOut,
}: ProfilePanelProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  const displayName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);
    setError("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      onSignedOut();
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl min-w-0 space-y-4">
      <button
        type="button"
        onClick={onBack}
        disabled={signingOut}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-f360-muted hover:text-f360-text transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to overview
      </button>

      <div className="rounded-3xl border border-f360-border bg-f360-panel p-6 sm:p-8 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10">
          <UserRound className="h-9 w-9 text-f360-green" />
        </div>

        <h2 className="mt-4 text-xl font-semibold text-f360-text break-words">
          {displayName || "Your account"}
        </h2>

        <p className="mt-2 text-sm text-f360-muted break-all">
          {user.email || "Email unavailable"}
        </p>

        <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-f360-green">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Signed in
        </span>
      </div>

      <div className="rounded-2xl border border-f360-border bg-f360-panel p-5">
        <h3 className="mb-4 text-sm font-semibold text-f360-text">
          Account information
        </h3>

        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-xl bg-f360-surface p-3">
            <Mail className="h-5 w-5 text-f360-muted" />
          </div>

          <div className="min-w-0">
            <p className="text-xs text-f360-muted">Email address</p>
            <p className="mt-1 break-all text-sm font-medium text-f360-text">
              {user.email || "Unavailable"}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-f360-red">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 text-sm font-semibold text-f360-red hover:bg-rose-500/10 disabled:opacity-50 transition"
      >
        {signingOut ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <LogOut className="h-5 w-5" />
        )}
        {signingOut ? "Signing out..." : "Sign out"}
      </button>
    </section>
  );
}
