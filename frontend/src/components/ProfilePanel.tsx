"use client";

import { ChangeEvent, FormEvent, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Coins,
  Pencil,
  Receipt,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getAuthHeaders, getApiError } from "@/lib/api-auth";
import { SUPPORTED_CURRENCIES, normalizeCurrency, type SupportedCurrency } from "@/lib/currency";
import { useCurrency } from "@/components/CurrencyProvider";
import type { User } from "@supabase/supabase-js";

type BannerKey = "horizon" | "obsidian" | "sandstone";

interface BannerOption {
  id: BannerKey;
  label: string;
  src: string;
}

const BANNER_OPTIONS: BannerOption[] = [
  { id: "horizon", label: "Emerald Horizon", src: "/images/banner-horizon.svg" },
  { id: "obsidian", label: "Slate Grid", src: "/images/banner-obsidian.svg" },
  { id: "sandstone", label: "Amber Ridge", src: "/images/banner-sandstone.svg" },
];

interface ProfilePanelProps {
  user: User;
  transactionCount?: number;
  goalCount?: number;
  onBack: () => void;
  onSignedOut: () => void;
}

function getInitials(name: string, email?: string): string {
  const source = name.trim() || (email ? email.split("@")[0] : "U");
  const parts = source
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatAccountDate(iso?: string): string {
  if (!iso) return "Active member";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Active member";
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

async function compressAvatarFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Invalid image format."));
    el.src = dataUrl;
  });

  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || 1) * scale));
  const height = Math.max(1, Math.round((img.height || 1) * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function ProfilePanel({
  user,
  transactionCount = 0,
  goalCount = 0,
  onBack,
  onSignedOut,
}: ProfilePanelProps) {
  const initialName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";

  const rawBanner = user.user_metadata?.profile_banner;
  const initialBanner: BannerKey =
    rawBanner === "obsidian" || rawBanner === "sandstone" || rawBanner === "horizon"
      ? rawBanner
      : "horizon";

  const initialAvatar =
    typeof user.user_metadata?.avatar_url === "string"
      ? user.user_metadata.avatar_url
      : "";

  const [savedName, setSavedName] = useState(initialName);
  const [nameInput, setNameInput] = useState(initialName);
  const [banner, setBanner] = useState<BannerKey>(initialBanner);
  const [avatarUrl, setAvatarUrl] = useState<string>(initialAvatar);
  const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { currency: preferredCurrency, setCurrency, savingCurrency } = useCurrency();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fallbackHandle = useMemo(() => {
    if (!user.email) return "Finance360 Member";
    return user.email.split("@")[0];
  }, [user.email]);

  const initials = useMemo(
    () => getInitials(savedName, user.email),
    [savedName, user.email]
  );

  const activeBanner = useMemo(
    () => BANNER_OPTIONS.find((b) => b.id === banner) || BANNER_OPTIONS[0],
    [banner]
  );

  const providerLabel = useMemo(() => {
    const raw = user.app_metadata?.provider;
    if (typeof raw !== "string" || !raw) return "Email & Password";
    return raw === "email"
      ? "Email & Password"
      : raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [user.app_metadata]);

  async function handleSaveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingName) return;

    const trimmed = nameInput.trim();
    setSavingName(true);
    setError("");
    setSuccess("");

    try {
      const { error: updErr } = await supabase.auth.updateUser({
        data: { full_name: trimmed },
      });
      if (updErr) throw updErr;

      setSavedName(trimmed);
      setEditingName(false);
      setSuccess(trimmed ? "Display name updated." : "Display name cleared.");
    } catch {
      setError("Unable to update display name. Please try again.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleSelectBanner(nextBanner: BannerKey) {
    if (nextBanner === banner) return;
    const prev = banner;
    setBanner(nextBanner);
    setError("");
    setSuccess("");

    try {
      const { error: updErr } = await supabase.auth.updateUser({
        data: { profile_banner: nextBanner },
      });
      if (updErr) throw updErr;
      setSuccess("Header background updated.");
    } catch {
      setBanner(prev);
      setError("Could not save banner preference.");
    }
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (PNG, JPG, or WebP).");
      return;
    }

    setUploadingPhoto(true);
    setError("");
    setSuccess("");

    try {
      const compressed = await compressAvatarFile(file);
      const { error: updErr } = await supabase.auth.updateUser({
        data: { avatar_url: compressed },
      });
      if (updErr) throw updErr;

      setAvatarUrl(compressed);
      setSuccess("Profile photo updated.");
    } catch {
      setError("Unable to upload profile photo. Please try a smaller image.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemovePhoto() {
    if (!avatarUrl || uploadingPhoto) return;
    setUploadingPhoto(true);
    setError("");
    setSuccess("");

    try {
      const { error: updErr } = await supabase.auth.updateUser({
        data: { avatar_url: "" },
      });
      if (updErr) throw updErr;

      setAvatarUrl("");
      setSuccess("Profile photo removed.");
    } catch {
      setError("Unable to remove profile photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setError("Unable to copy user ID.");
    }
  }

  async function handleSelectCurrency(nextCode: SupportedCurrency) {
    if (nextCode === preferredCurrency || savingCurrency) return;
    setError("");
    setSuccess("");

    try {
      await setCurrency(nextCode);
      setSuccess(`Display currency updated to ${nextCode}. All amounts converted.`);
    } catch {
      setError("Unable to save display currency.");
    }
  }

  async function handleDeleteAccount() {
    if (deletingAccount || deletePhrase.trim().toUpperCase() !== "DELETE") return;

    setDeletingAccount(true);
    setError("");
    setSuccess("");

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const authHeaders = await getAuthHeaders(user.id);
      const res = await fetch(`${apiUrl}/account`, {
        method: "DELETE",
        headers: {
          ...authHeaders,
        },
      });

      if (!res.ok) {
        const msg = await getApiError(res, "Unable to delete account.");
        throw new Error(msg);
      }

      await supabase.auth.signOut();
      onSignedOut();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete account. Please try again."
      );
      setDeletingAccount(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");

    try {
      const { error: signOutErr } = await supabase.auth.signOut();
      if (signOutErr) throw signOutErr;
      onSignedOut();
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl min-w-0 space-y-5 pb-28">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          disabled={signingOut}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl px-1.5 text-sm font-medium text-f360-muted hover:text-f360-text transition cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to overview
        </button>
      </div>

      {success && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-f360-green"
        >
          {success}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs font-medium text-f360-red"
        >
          {error}
        </p>
      )}

      {/* Executive Profile Card with Photographic Banner */}
      <div className="overflow-hidden rounded-3xl border border-f360-border bg-f360-panel shadow-xs">
        <div className="relative h-28 sm:h-32 w-full overflow-hidden border-b border-f360-border/60">
          <img
            src={activeBanner.src}
            alt={activeBanner.label}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent"
          />
        </div>

        <div className="px-5 pb-6 sm:px-7 sm:pb-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="relative -mt-10 sm:-mt-11 shrink-0">
                <div className="flex h-20 w-20 sm:h-22 sm:w-22 items-center justify-center overflow-hidden rounded-2xl border-4 border-f360-panel bg-emerald-950 text-xl sm:text-2xl font-bold tracking-tight text-emerald-300 shadow-sm">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={savedName || fallbackHandle}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload profile photo"
                  aria-label="Upload profile photo"
                  className="absolute bottom-1 right-1 flex h-7 w-7 items-center justify-center rounded-lg border border-f360-border bg-f360-panel/95 text-f360-text shadow-xs hover:bg-f360-surface disabled:opacity-50 transition cursor-pointer"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-f360-green" />
                  ) : (
                    <Camera className="h-3.5 w-3.5 text-f360-green" />
                  )}
                </button>
              </div>

              <div className="min-w-0 pt-2.5 sm:pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-semibold text-f360-text truncate">
                    {savedName || fallbackHandle}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-f360-green">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Online
                  </span>
                </div>
                <p className="mt-0.5 text-xs sm:text-sm text-f360-muted truncate">
                  {user.email || "Email unavailable"} · Joined{" "}
                  {formatAccountDate(user.created_at)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {avatarUrl && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleRemovePhoto}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-f360-border bg-f360-bg px-3 text-xs font-medium text-f360-muted hover:text-f360-red hover:border-rose-500/30 disabled:opacity-50 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove photo
                </button>
              )}

              {!editingName && (
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(savedName);
                    setEditingName(true);
                    setError("");
                    setSuccess("");
                  }}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-f360-border bg-f360-bg px-3.5 text-xs font-medium text-f360-text hover:bg-f360-surface transition cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-f360-green" />
                  Edit name
                </button>
              )}
            </div>
          </div>

          {editingName && (
            <form
              onSubmit={handleSaveName}
              className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 border-t border-f360-border/70 pt-4"
            >
              <input
                type="text"
                maxLength={80}
                disabled={savingName}
                placeholder="Your display name..."
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="min-h-10 flex-1 rounded-xl border border-f360-border bg-f360-bg px-3.5 text-sm text-f360-text placeholder:text-f360-muted focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingName}
                  onClick={() => {
                    setEditingName(false);
                    setError("");
                  }}
                  className="min-h-10 flex-1 sm:flex-initial rounded-xl border border-f360-border px-3.5 text-xs font-medium text-f360-secondary hover:bg-f360-surface transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingName}
                  className="inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 transition cursor-pointer"
                >
                  {savingName && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save name
                </button>
              </div>
            </form>
          )}

          {/* 3-Photo Header Backdrop Picker */}
          <div className="mt-6 border-t border-f360-border/70 pt-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-f360-muted">
                Header Backdrop
              </span>
              <span className="text-xs text-f360-muted">
                {activeBanner.label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {BANNER_OPTIONS.map((opt) => {
                const selected = opt.id === banner;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleSelectBanner(opt.id)}
                    className={`group relative overflow-hidden rounded-2xl border text-left transition cursor-pointer ${
                      selected
                        ? "border-emerald-500 ring-2 ring-emerald-500/30"
                        : "border-f360-border hover:border-f360-muted"
                    }`}
                  >
                    <div className="relative h-14 sm:h-16 w-full">
                      <img
                        src={opt.src}
                        alt={opt.label}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-slate-950/35 group-hover:bg-slate-950/20 transition" />
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div className="bg-f360-bg px-2.5 py-2">
                      <p className="truncate text-[11px] sm:text-xs font-medium text-f360-text">
                        {opt.label}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bento Metrics Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="rounded-2xl border border-f360-border bg-f360-panel p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-f360-muted">
              Transactions
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-f360-green">
              <Receipt className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-semibold text-f360-text tabular-nums">
            {transactionCount}
          </p>
        </div>

        <div className="rounded-2xl border border-f360-border bg-f360-panel p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-f360-muted">
              Active Goals
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-f360-green">
              <Target className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-semibold text-f360-text tabular-nums">
            {goalCount}
          </p>
        </div>

        <div className="rounded-2xl border border-f360-border bg-f360-panel p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-f360-muted">
              Co-Pilot
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-f360-green">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-semibold text-f360-text">
            Ready
          </p>
        </div>
      </div>

      {/* Account & Security List */}
      <div className="overflow-hidden rounded-3xl border border-f360-border bg-f360-panel divide-y divide-f360-border/70">
        <div className="px-5 py-3.5 sm:px-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-f360-muted">
            Account & Security
          </h3>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-f360-surface text-f360-muted">
              <Mail className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-f360-muted">Email address</p>
              <p className="truncate text-sm font-medium text-f360-text">
                {user.email || "Unavailable"}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-f360-green">
            Verified
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-f360-surface text-f360-muted">
              <Coins className="h-4 w-4 text-f360-green" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-f360-muted">Display currency</p>
              <p className="truncate text-sm font-medium text-f360-text">
                Normalizes totals &amp; charts
              </p>
            </div>
          </div>

          <select
            aria-label="Display currency"
            disabled={savingCurrency}
            value={preferredCurrency}
            onChange={(e) => void handleSelectCurrency(normalizeCurrency(e.target.value))}
            className="h-9 rounded-xl border border-f360-border bg-f360-bg px-3 text-xs font-semibold text-f360-text focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            {SUPPORTED_CURRENCIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-f360-surface text-f360-muted">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-f360-muted">Authentication</p>
              <p className="truncate text-sm font-medium text-f360-text">
                {providerLabel} · Row-Level Security
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-f360-surface text-f360-muted">
              <KeyRound className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-f360-muted">Workspace ID</p>
              <p className="truncate font-mono text-xs text-f360-secondary">
                {user.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-f360-border bg-f360-bg px-3 text-xs font-medium text-f360-secondary hover:text-f360-text transition cursor-pointer"
          >
            {copiedId ? (
              <>
                <Check className="h-3.5 w-3.5 text-f360-green" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      {/* Session & Account Removal */}
      <div className="rounded-3xl border border-f360-border bg-f360-panel px-5 py-4 sm:px-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-f360-text">Current device session</p>
            <p className="text-xs text-f360-muted">
              Log out of your Finance360 account on this browser.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut || deletingAccount}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-f360-border bg-f360-bg px-4 text-xs font-semibold text-f360-text hover:bg-f360-surface disabled:opacity-50 transition cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-f360-border/70 pt-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-f360-red">Delete account</p>
            <p className="text-xs text-f360-muted">
              Permanently remove your login and workspace records.
            </p>
          </div>

          <button
            type="button"
            disabled={signingOut || deletingAccount}
            onClick={() => {
              setConfirmDeleteOpen((prev) => !prev);
              setDeletePhrase("");
              setError("");
            }}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 text-xs font-semibold text-f360-red hover:bg-rose-500/10 disabled:opacity-50 transition cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        </div>

        {confirmDeleteOpen && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-3">
            <p className="text-xs text-f360-secondary">
              This action is permanent and cannot be undone. Type{" "}
              <span className="font-mono font-semibold text-f360-text">DELETE</span>{" "}
              to confirm account removal.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                disabled={deletingAccount}
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
                placeholder="Type DELETE to confirm"
                aria-label="Type DELETE to confirm"
                className="min-h-10 flex-1 rounded-xl border border-f360-border bg-f360-bg px-3.5 text-sm text-f360-text placeholder:text-f360-muted focus:border-rose-500 focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => {
                    setConfirmDeleteOpen(false);
                    setDeletePhrase("");
                  }}
                  className="min-h-10 rounded-xl border border-f360-border px-3.5 text-xs font-medium text-f360-secondary hover:bg-f360-surface transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={deletingAccount || deletePhrase.trim().toUpperCase() !== "DELETE"}
                  onClick={() => void handleDeleteAccount()}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40 transition cursor-pointer"
                >
                  {deletingAccount && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {deletingAccount ? "Deleting..." : "Permanently delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
