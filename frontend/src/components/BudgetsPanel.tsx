"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Wallet, Plus, Pencil, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCurrency } from "@/components/CurrencyProvider";

interface TransactionItem {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

interface CategoryBudget {
  id: string;
  category: string;
  monthly_limit: number;
}

const DEFAULT_CATEGORIES = [
  "Food & Dining",
  "Groceries",
  "Transport",
  "Subscriptions",
  "Shopping",
  "General",
];

function currentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthLabel(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) return ym;
  return new Date(Date.UTC(year, monthIdx, 1)).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function BudgetsPanel({
  userId,
  transactions,
}: {
  userId: string;
  transactions: TransactionItem[];
}) {
  const { format: fmtMoney } = useCurrency();
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);

  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState<string>("Food & Dining");
  const [customCategory, setCustomCategory] = useState<string>("");
  const [limitInput, setLimitInput] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadBudgets = useCallback(async () => {
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from("category_budgets")
      .select("id, category, monthly_limit")
      .eq("user_id", userId)
      .order("category", { ascending: true });

    if (fetchErr) {
      setError("Unable to load category budgets. Make sure migration 003 is applied.");
    } else {
      setBudgets((data as CategoryBudget[]) || []);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYearMonth()]);
    for (const tx of transactions) {
      if (tx.tx_date && tx.tx_date.length >= 7) {
        set.add(tx.tx_date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (
        tx.kind === "expense" &&
        tx.tx_date &&
        tx.tx_date.startsWith(selectedMonth)
      ) {
        const key = (tx.category || "General").trim().toLowerCase();
        map.set(key, (map.get(key) || 0) + Math.abs(Number(tx.amount) || 0));
      }
    }
    return map;
  }, [transactions, selectedMonth]);

  const rows = useMemo(() => {
    return budgets.map((b) => {
      const spent = spentByCategory.get(b.category.trim().toLowerCase()) || 0;
      const limit = Number(b.monthly_limit) || 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      const remaining = limit - spent;
      return {
        ...b,
        spent,
        limit,
        pct,
        remaining,
      };
    });
  }, [budgets, spentByCategory]);

  const totals = useMemo(() => {
    const totalLimit = rows.reduce((s, r) => s + r.limit, 0);
    const totalSpent = rows.reduce((s, r) => s + r.spent, 0);
    return { totalLimit, totalSpent };
  }, [rows]);

  function openCreate() {
    setError("");
    setSuccess("");
    setCategory("Food & Dining");
    setCustomCategory("");
    setLimitInput("");
    setFormOpen(true);
  }

  function openEdit(budget: CategoryBudget) {
    setError("");
    setSuccess("");
    if (DEFAULT_CATEGORIES.includes(budget.category)) {
      setCategory(budget.category);
      setCustomCategory("");
    } else {
      setCategory("__custom__");
      setCustomCategory(budget.category);
    }
    setLimitInput(String(budget.monthly_limit));
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;

    setError("");
    setSuccess("");

    const chosenCategory =
      category === "__custom__" ? customCategory.trim() : category.trim();
    const numericLimit = Number(limitInput);

    if (!chosenCategory) {
      setError("Please select or enter a category name.");
      return;
    }

    if (!Number.isFinite(numericLimit) || numericLimit <= 0) {
      setError("Please enter a valid monthly limit greater than $0.");
      return;
    }

    setBusy(true);
    try {
      const { error: upsertErr } = await supabase
        .from("category_budgets")
        .upsert(
          {
            user_id: userId,
            category: chosenCategory,
            monthly_limit: numericLimit,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,category" }
        );

      if (upsertErr) throw upsertErr;

      await loadBudgets();
      setFormOpen(false);
      setSuccess(`Saved ${fmtMoney(numericLimit)}/mo budget for ${chosenCategory}.`);
    } catch {
      setError("Unable to save category budget.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (busy) return;
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const { error: delErr } = await supabase
        .from("category_budgets")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);

      if (delErr) throw delErr;

      setBudgets((prev) => prev.filter((item) => item.id !== id));
      setSuccess("Category budget removed.");
    } catch {
      setError("Unable to remove category budget.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <Wallet className="h-4 w-4 text-f360-green" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              Monthly Category Budgets
            </h2>
            <p className="text-xs text-f360-muted">
              Track actual monthly spending against category limits
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select budget month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl bg-f360-surface border border-f360-border px-2.5 py-2 text-xs text-f360-text focus:outline-none"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-f360-green px-3 py-2 text-xs font-semibold text-slate-950 hover:opacity-95 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Set budget
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-f360-red">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-f360-green">
          {success}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-f360-border bg-f360-surface p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-f360-secondary">Category</span>
              <select
                value={category}
                disabled={busy}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-f360-panel border border-f360-border px-3 py-2 text-sm text-f360-text"
              >
                {DEFAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom__">Custom category...</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-f360-secondary">
                Monthly limit ($)
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="300.00"
                disabled={busy}
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
                className="w-full rounded-xl bg-f360-panel border border-f360-border px-3 py-2 text-sm text-f360-text"
              />
            </label>
          </div>

          {category === "__custom__" && (
            <label className="block space-y-1">
              <span className="text-xs text-f360-secondary">
                Custom category name
              </span>
              <input
                type="text"
                placeholder="e.g., Health & Fitness"
                disabled={busy}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="w-full rounded-xl bg-f360-panel border border-f360-border px-3 py-2 text-sm text-f360-text"
              />
            </label>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-f360-border px-3 py-1.5 text-xs font-medium text-f360-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-f360-green px-3.5 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save budget"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-f360-muted py-4 text-center">
          Loading category budgets...
        </p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-f360-muted py-6 text-center">
          No category budgets set yet. Click <strong>Set budget</strong> or ask
          the AI Co-Pilot (e.g., <em>&quot;Set my Food &amp; Dining budget to $300&quot;</em>).
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-f360-muted border-b border-f360-border/60 pb-2">
            <span>
              Total Budgeted ({formatMonthLabel(selectedMonth)}):{" "}
              <strong className="text-f360-text">
                {fmtMoney(totals.totalLimit)}
              </strong>
            </span>
            <span>
              Total Spent:{" "}
              <strong className="text-f360-text">
                {fmtMoney(totals.totalSpent)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rows.map((row) => {
              const barWidth = Math.min(100, Math.max(0, row.pct));
              const isOver = row.pct > 100;
              const isWarn = !isOver && row.pct >= 80;
              const barColor = isOver
                ? "bg-rose-500"
                : isWarn
                ? "bg-amber-400"
                : "bg-emerald-400";
              const statusColor = isOver
                ? "text-f360-red"
                : isWarn
                ? "text-amber-400"
                : "text-f360-green";

              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-f360-border/80 bg-f360-surface/60 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-f360-text">
                      {row.category}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        aria-label={`Edit ${row.category} budget`}
                        className="p-1.5 rounded-lg text-f360-muted hover:text-f360-text"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        aria-label={`Delete ${row.category} budget`}
                        className="p-1.5 rounded-lg text-f360-muted hover:text-f360-red"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-f360-secondary">
                      {fmtMoney(row.spent)} / {fmtMoney(row.limit)}
                    </span>
                    <span className={`font-medium ${statusColor}`}>
                      {row.remaining >= 0
                        ? `${fmtMoney(row.remaining)} left (${row.pct.toFixed(0)}%)`
                        : `${fmtMoney(Math.abs(row.remaining))} over (${row.pct.toFixed(0)}%)`}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-f360-panel overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
