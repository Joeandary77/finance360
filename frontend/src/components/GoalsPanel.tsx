"use client";

import { useState, useRef, type FormEvent } from "react";
import {
  Plus,
  Target,
  Pencil,
  Trash2,
  CheckCircle2,
  CalendarDays,
  Loader2,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCurrency } from "@/components/CurrencyProvider";

interface Goal {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  accent_color: string | null;
}

interface GoalsPanelProps {
  userId: string;
  goals: Goal[];
  onUpsert: (goal: Goal) => void;
  onRemove: (id: string) => void;
}

const EMPTY_FORM = {
  title: "",
  target: "",
  current: "0",
  date: "",
};

const inputStyle =
  "w-full min-h-12 min-w-0 rounded-xl border border-f360-input-border bg-f360-bg px-3 py-2.5 text-base text-f360-text focus:outline-none focus:border-emerald-500 disabled:opacity-60";

const iconButton =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-f360-border hover:bg-f360-surface disabled:opacity-50 transition";

export default function GoalsPanel({
  userId,
  goals,
  onUpsert,
  onRemove,
}: GoalsPanelProps) {
  const { format } = useCurrency();
  const money = (value: number) => format(Number(value) || 0, "USD");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const formRef = useRef<HTMLFormElement>(null);

  const totalSaved = goals.reduce(
    (sum, goal) => sum + Number(goal.current_amount),
    0
  );

  const totalTarget = goals.reduce(
    (sum, goal) => sum + Number(goal.target_amount),
    0
  );

  const completed = goals.filter(
    (goal) =>
      Number(goal.current_amount) >= Number(goal.target_amount)
  ).length;

  function showForm() {
    setFormOpen(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }

  function createGoal() {
    setEditingId(null);
    setDeletingId(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setSuccess("");
    showForm();
  }

  function editGoal(goal: Goal) {
    setEditingId(goal.id);
    setDeletingId(null);
    setError("");
    setSuccess("");

    setForm({
      title: goal.title,
      target: String(goal.target_amount),
      current: String(goal.current_amount),
      date: goal.target_date || "",
    });

    showForm();
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
  }

  function getLocalToday(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    const target = Number(form.target);
    const current = Number(form.current);
    const maxAmount = 999999999999.99;

    setError("");
    setSuccess("");

    if (!form.title.trim()) {
      setError("Please enter a goal name.");
      return;
    }

    if (
      !form.target.trim() ||
      !Number.isFinite(target) ||
      target <= 0 ||
      target > maxAmount
    ) {
      setError("Please enter a valid target amount.");
      return;
    }

    if (
      !form.current.trim() ||
      !Number.isFinite(current) ||
      current < 0 ||
      current > maxAmount
    ) {
      setError("Please enter a valid saved amount.");
      return;
    }

    const today = getLocalToday();
    const existingGoal = editingId ? goals.find((g) => g.id === editingId) : null;
    const isUnchangedLegacyDate =
      Boolean(existingGoal?.target_date) && existingGoal?.target_date === form.date;

    if (form.date && form.date < today && !isUnchangedLegacyDate) {
      setError("Target date cannot be in the past.");
      return;
    }

    setBusy(true);

    const payload = {
      title: form.title.trim(),
      target_amount: target,
      current_amount: current,
      target_date: form.date || null,
    };

    try {
      const query = editingId
        ? supabase
            .from("savings_goals")
            .update(payload)
            .eq("id", editingId)
            .eq("user_id", userId)
        : supabase
            .from("savings_goals")
            .insert({
              ...payload,
              user_id: userId,
            });

      const { data, error } = await query
        .select(
          "id,title,target_amount,current_amount,target_date,accent_color"
        )
        .single();

      if (error || !data) {
        throw new Error("Goal could not be saved.");
      }

      onUpsert(data as Goal);

      setSuccess(
        editingId
          ? "Goal updated successfully."
          : "Your new goal has been created."
      );

      closeForm();
    } catch {
      setError("Unable to save your goal. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteGoal(id: string) {
    if (busy || deletingId !== id) return;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const { data, error } = await supabase
        .from("savings_goals")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id")
        .single();

      if (error || !data) {
        throw new Error("Goal could not be deleted.");
      }

      onRemove(id);

      if (editingId === id) closeForm();

      setDeletingId(null);
      setSuccess("Goal deleted successfully.");
    } catch {
      setError("Unable to delete your goal. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4">
          <p className="text-xs text-f360-muted">
            Total saved
          </p>
          <p className="mt-2 tabular-nums text-base sm:text-xl font-bold text-f360-green [overflow-wrap:normal] [word-break:keep-all]">
            {money(totalSaved)}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4">
          <p className="text-xs text-f360-muted">
            Total target
          </p>
          <p className="mt-2 tabular-nums text-base sm:text-xl font-bold text-f360-text [overflow-wrap:normal] [word-break:keep-all]">
            {money(totalTarget)}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-f360-border bg-f360-panel p-4">
          <p className="text-xs text-f360-muted">
            Completed goals
          </p>
          <p className="mt-2 text-xl font-bold text-f360-text">
            {completed} / {goals.length}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-f360-text">
          Your goals
        </h2>

        <button
          type="button"
          onClick={createGoal}
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 transition"
        >
          <Plus className="h-4 w-4" />
          New goal
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-f360-red"
        >
          {error}
        </p>
      )}

      {success && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-f360-green"
        >
          {success}
        </p>
      )}

      {formOpen && (
        <form
          ref={formRef}
          onSubmit={saveGoal}
          className="scroll-mt-4 rounded-2xl border border-f360-border bg-f360-panel p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-f360-text">
              {editingId ? "Edit goal" : "Create a goal"}
            </h3>

            <button
              type="button"
              onClick={closeForm}
              disabled={busy}
              aria-label="Close goal form"
              className={iconButton}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm text-f360-secondary">
              Goal name
            </span>
            <input
              required
              maxLength={100}
              disabled={busy}
              value={form.title}
              onChange={(e) =>
                setForm({ ...form, title: e.target.value })
              }
              placeholder="e.g. Japan Trip"
              className={inputStyle}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-sm text-f360-secondary">
                Target amount ($)
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                max="999999999999.99"
                step="0.01"
                required
                disabled={busy}
                value={form.target}
                onChange={(e) =>
                  setForm({ ...form, target: e.target.value })
                }
                className={inputStyle}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm text-f360-secondary">
                Amount already saved ($)
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="999999999999.99"
                step="0.01"
                required
                disabled={busy}
                value={form.current}
                onChange={(e) =>
                  setForm({ ...form, current: e.target.value })
                }
                className={inputStyle}
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm text-f360-secondary">
              Target date (optional)
            </span>
            <input
              type="date"
              min={getLocalToday()}
              disabled={busy}
              value={form.date}
              onChange={(e) =>
                setForm({ ...form, date: e.target.value })
              }
              className={inputStyle}
            />
          </label>

          <p className="text-xs text-f360-muted">
            Saved amounts track your progress only.
            They do not transfer money or create transactions.
          </p>

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 transition"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy
              ? "Saving..."
              : editingId
                ? "Save changes"
                : "Create goal"}
          </button>
        </form>
      )}

      {goals.length === 0 && !formOpen && (
        <div className="rounded-2xl border border-dashed border-f360-border bg-f360-panel p-8 text-center">
          <Target className="mx-auto h-10 w-10 text-f360-green" />
          <h3 className="mt-4 font-semibold text-f360-text">
            Your journey starts here
          </h3>
          <p className="mt-2 text-sm text-f360-muted">
            Create your first savings goal and track your
            progress over time.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {goals.map((goal) => {
          const target = Number(goal.target_amount);
          const current = Number(goal.current_amount);

          const percent = target > 0
            ? Math.max(0, Math.round(current / target * 100))
            : 0;

          const finished = percent >= 100;
          const color =
            goal.accent_color &&
            /^#[0-9a-fA-F]{6}$/.test(goal.accent_color)
              ? goal.accent_color
              : "#10B981";

          return (
            <article
              key={goal.id}
              className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `${color}20`,
                    color,
                  }}
                >
                  <Target className="h-6 w-6" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="wrap-break-word font-semibold text-f360-text">
                    {goal.title}
                  </h3>

                  <p className="mt-1 flex items-center gap-1 text-xs text-f360-muted">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" />

                    {goal.target_date
                      ? new Date(
                          `${goal.target_date}T00:00:00`
                        ).toLocaleDateString()
                      : "No deadline"}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => editGoal(goal)}
                  aria-label={`Edit ${goal.title}`}
                  title="Edit goal"
                  className={`${iconButton} text-f360-muted`}
                >
                  <Pencil className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDeletingId(goal.id);
                    setError("");
                    setSuccess("");
                  }}
                  aria-label={`Delete ${goal.title}`}
                  title="Delete goal"
                  className={`${iconButton} text-f360-red`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="wrap-break-word text-xl font-bold text-f360-text">
                    {money(current)}
                  </p>
                  <p className="text-xs text-f360-muted">
                    of {money(target)}
                  </p>
                </div>

                <span className="text-sm font-semibold text-f360-green">
                  {percent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-label={`${goal.title} progress`}
                aria-valuenow={Math.min(100, percent)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 overflow-hidden rounded-full bg-f360-surface"
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, percent)}%`,
                    backgroundColor: color,
                  }}
                />
              </div>

              {finished ? (
                <div className="flex items-center gap-2 text-sm font-medium text-f360-green">
                  <CheckCircle2 className="h-5 w-5" />
                  Goal completed!
                </div>
              ) : (
                <p className="text-sm text-f360-muted">
                  {money(Math.max(0, target - current))} remaining
                </p>
              )}

              {deletingId === goal.id ? (
                <div className="space-y-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
                  <p className="text-sm text-f360-red wrap-break-word">
                    Delete this goal permanently?
                    Your transactions will not be affected.
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeletingId(null)}
                      className="min-h-11 rounded-xl border border-f360-border text-sm text-f360-secondary"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteGoal(goal.id)}
                      className="min-h-11 rounded-xl bg-rose-700 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {busy ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => editGoal(goal)}
                  className="min-h-11 w-full rounded-xl border border-f360-border text-sm font-medium text-f360-green hover:bg-emerald-500/5 disabled:opacity-50 transition"
                >
                  Update progress
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

