"use client";

import { useEffect, useMemo, useState } from "react";
import { PieChart, BarChart3 } from "lucide-react";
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

type BillingCycle = "weekly" | "monthly" | "yearly" | string;

interface SubscriptionRow {
  id: string;
  name: string;
  amount: number;
  billing_cycle: BillingCycle;
  category?: string | null;
  is_active?: boolean | null;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Food & Dining": "#10B981",
  Groceries: "#34D399",
  Transport: "#38BDF8",
  Subscriptions: "#8B5CF6",
  Shopping: "#F59E0B",
  General: "#94A3B8",
};

function toMonthlyRate(amount: number, cycle: BillingCycle): number {
  const safeAmt = Math.abs(Number(amount) || 0);
  switch ((cycle || "monthly").toLowerCase()) {
    case "weekly":
      return (safeAmt * 52) / 12;
    case "yearly":
    case "annual":
      return safeAmt / 12;
    case "quarterly":
      return safeAmt / 3;
    default:
      return safeAmt;
  }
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

export default function FinanceCharts({
  transactions,
  userId,
}: {
  transactions: TransactionItem[];
  userId?: string;
}) {
  const { format: fmtMoney } = useCurrency();
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"cash" | "run_rate">("cash");
  const [flowMode, setFlowMode] = useState<"daily" | "monthly">("monthly");
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);

  useEffect(() => {
    let active = true;
    async function loadSubs() {
      if (!userId) return;
      const { data, error } = await supabase
        .from("subscriptions")
        .select("id, name, amount, billing_cycle, category, is_active")
        .eq("user_id", userId);
      if (!active || error || !data) return;
      const activeSubs = (data as SubscriptionRow[]).filter(
        (s) => s.is_active !== false
      );
      setSubscriptions(activeSubs);
    }
    loadSubs();
    return () => {
      active = false;
    };
  }, [userId, transactions]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (tx.tx_date && tx.tx_date.length >= 7) {
        set.add(tx.tx_date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    if (selectedMonth === "all") return transactions;
    return transactions.filter(
      (tx) => tx.tx_date && tx.tx_date.startsWith(selectedMonth)
    );
  }, [transactions, selectedMonth]);

  const { categories, totalAmount, dailyBars, monthlyBars } = useMemo(() => {
    const catMap = new Map<string, number>();
    let sum = 0;

    if (viewMode === "cash") {
      for (const tx of filteredTransactions) {
        if (tx.kind === "expense") {
          const amt = Math.abs(Number(tx.amount) || 0);
          const catName = tx.category || "General";
          sum += amt;
          catMap.set(catName, (catMap.get(catName) || 0) + amt);
        }
      }
    } else {
      for (const sub of subscriptions) {
        const monthly = toMonthlyRate(sub.amount, sub.billing_cycle);
        const catName = (sub.category || "Subscriptions").trim() || "Subscriptions";
        sum += monthly;
        catMap.set(catName, (catMap.get(catName) || 0) + monthly);
      }
    }

    const dayMap = new Map<string, { income: number; expense: number }>();
    for (const tx of filteredTransactions) {
      const amt = Math.abs(Number(tx.amount) || 0);
      const day = tx.tx_date || "Unknown";
      const existing = dayMap.get(day) || { income: 0, expense: 0 };
      if (tx.kind === "expense") {
        existing.expense += amt;
      } else if (tx.kind === "income") {
        existing.income += amt;
      }
      dayMap.set(day, existing);
    }

    const sortedCats = Array.from(catMap.entries())
      .map(([name, value]) => ({
        name,
        value,
        pct: sum > 0 ? (value / sum) * 100 : 0,
        color: CATEGORY_COLORS[name] || "#6366F1",
      }))
      .sort((a, b) => b.value - a.value);

    const sortedDays = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([date, vals]) => ({
        date: date.slice(5),
        ...vals,
      }));

    const monthMap = new Map<string, { income: number; expense: number }>();
    for (const tx of transactions) {
      if (!tx.tx_date || tx.tx_date.length < 7) continue;
      const ym = tx.tx_date.slice(0, 7);
      const amt = Math.abs(Number(tx.amount) || 0);
      const existing = monthMap.get(ym) || { income: 0, expense: 0 };
      if (tx.kind === "expense") {
        existing.expense += amt;
      } else if (tx.kind === "income") {
        existing.income += amt;
      }
      monthMap.set(ym, existing);
    }

    const sortedMonths = Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([ym, vals]) => {
        const netSavings = vals.income - vals.expense;
        const savingsRate =
          vals.income > 0 ? (netSavings / vals.income) * 100 : 0;
        return {
          ym,
          label: `${formatMonthLabel(ym).split(" ")[0]} '${ym.slice(2, 4)}`,
          fullLabel: formatMonthLabel(ym),
          income: vals.income,
          expense: vals.expense,
          netSavings,
          savingsRate,
        };
      });

    return {
      categories: sortedCats,
      totalAmount: sum,
      dailyBars: sortedDays,
      monthlyBars: sortedMonths,
    };
  }, [transactions, filteredTransactions, subscriptions, viewMode]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  const maxBarValue = useMemo(() => {
    let max = 100;
    const activeSeries = flowMode === "monthly" ? monthlyBars : dailyBars;
    for (const d of activeSeries) {
      if (d.income > max) max = d.income;
      if (d.expense > max) max = d.expense;
    }
    return max;
  }, [flowMode, dailyBars, monthlyBars]);

  const savingsSummary = useMemo(() => {
    if (monthlyBars.length === 0) {
      return { avgNet: 0, latestRate: 0, latestNet: 0 };
    }
    const totalNet = monthlyBars.reduce((acc, m) => acc + m.netSavings, 0);
    const latest = monthlyBars[monthlyBars.length - 1];
    return {
      avgNet: totalNet / monthlyBars.length,
      latestRate: latest.savingsRate,
      latestNet: latest.netSavings,
    };
  }, [monthlyBars]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Spending by Category Donut */}
      <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <PieChart className="h-4 w-4 text-f360-green" />
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              {viewMode === "cash"
                ? "Actual Spending by Category"
                : "Monthly Subscription Run-Rate"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex rounded-lg bg-f360-surface p-0.5 border border-f360-border/70 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode("cash")}
                className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md font-medium transition ${
                  viewMode === "cash"
                    ? "bg-f360-panel text-f360-text shadow-sm"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                Cash Paid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("run_rate")}
                className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md font-medium transition ${
                  viewMode === "run_rate"
                    ? "bg-f360-panel text-f360-text shadow-sm"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                Monthly Run-Rate
              </button>
            </div>

            {viewMode === "cash" && (
              <select
                aria-label="Filter spending by month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg bg-f360-surface border border-f360-border/80 px-2 py-1 text-[11px] text-f360-text focus:outline-none"
              >
                <option value="all">All Months</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthLabel(ym)}
                  </option>
                ))}
              </select>
            )}

            <span className="w-full sm:w-auto text-xs text-f360-muted tabular-nums">
              {viewMode === "cash"
                ? `Total: ${fmtMoney(totalAmount)}`
                : `${fmtMoney(totalAmount)}/mo`}
            </span>
          </div>
        </div>

        {categories.length === 0 ? (
          <p className="text-xs text-f360-muted py-10 text-center">
            {viewMode === "cash"
              ? "No expenses found for this period."
              : "Add active subscriptions to see your monthly run-rate."}
          </p>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative h-36 w-36 shrink-0 flex flex-wrap items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 130 130">
                <circle
                  cx="65"
                  cy="65"
                  r={radius}
                  fill="transparent"
                  stroke="var(--f360-track)"
                  strokeWidth="16"
                />
                {categories.map((cat) => {
                  const dashLength = (cat.pct / 100) * circumference;
                  const dashOffset = -(cumulativePct / 100) * circumference;
                  cumulativePct += cat.pct;
                  return (
                    <circle
                      key={cat.name}
                      cx="65"
                      cy="65"
                      r={radius}
                      fill="transparent"
                      stroke={cat.color}
                      strokeWidth="16"
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] text-f360-muted">
                  {viewMode === "cash" ? "Top Spend" : "Top Monthly"}
                </span>
                <span className="text-xs font-bold text-f360-text max-w-[78px] truncate">
                  {categories[0]?.name}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2">
              {categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-f360-secondary font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="text-f360-muted">
                      {fmtMoney(cat.value)}
                      {viewMode === "run_rate" ? "/mo" : ""} ({cat.pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-f360-surface overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Income vs Expense Cash Flow & Multi-Month Trend */}
      <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <BarChart3 className="h-4 w-4 shrink-0 text-f360-purple" />
              <h2 className="text-sm sm:text-base font-semibold text-f360-text truncate">
                Cash Flow &amp; Savings Trend
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-f360-muted shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Income
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Expense
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-f360-muted">
              {flowMode === "monthly" ? "Last 6 active months" : "Last 7 active dates"}
            </span>

            <div className="inline-flex rounded-lg bg-f360-surface p-0.5 border border-f360-border/70 text-[11px]">
              <button
                type="button"
                onClick={() => setFlowMode("monthly")}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  flowMode === "monthly"
                    ? "bg-f360-panel text-f360-text shadow-sm"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setFlowMode("daily")}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  flowMode === "daily"
                    ? "bg-f360-panel text-f360-text shadow-sm"
                    : "text-f360-muted hover:text-f360-text"
                }`}
              >
                By Date
              </button>
            </div>
          </div>
        </div>

        {flowMode === "monthly" ? (
          monthlyBars.length === 0 ? (
            <p className="text-xs text-f360-muted py-10 text-center">
              No monthly income or expense activity recorded yet.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-f360-border/70 bg-f360-bg/60 p-2.5 text-xs">
                <div>
                  <span className="text-[11px] text-f360-muted block">
                    Avg Monthly Net Savings
                  </span>
                  <span
                    className={`font-semibold ${
                      savingsSummary.avgNet >= 0
                        ? "text-f360-green"
                        : "text-f360-red"
                    }`}
                  >
                    {fmtMoney(savingsSummary.avgNet, "USD", { signed: true })}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-f360-muted block">
                    Latest Savings Rate
                  </span>
                  <span
                    className={`font-semibold ${
                      savingsSummary.latestRate >= 0
                        ? "text-f360-green"
                        : "text-f360-red"
                    }`}
                  >
                    {savingsSummary.latestRate.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="h-36 flex flex-wrap items-end justify-between gap-2 pt-3 px-1">
                {monthlyBars.map((m) => {
                  const incHeight = Math.round((m.income / maxBarValue) * 100);
                  const expHeight = Math.round((m.expense / maxBarValue) * 100);
                  const tip = `${m.fullLabel} | Income: ${fmtMoney(m.income)} | Expense: ${fmtMoney(m.expense)} | Net: ${
                    m.netSavings < 0 ? "-" : "+"
                  }$${Math.abs(m.netSavings).toFixed(
                    2
                  )} (${m.savingsRate.toFixed(1)}%)`;
                  return (
                    <div
                      key={m.ym}
                      title={tip}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <span
                        className={`text-[10px] font-mono ${
                          m.savingsRate >= 0
                            ? "text-f360-green"
                            : "text-f360-red"
                        }`}
                      >
                        {m.savingsRate.toFixed(0)}%
                      </span>
                      <div className="w-full flex items-end justify-center gap-1 h-24">
                        <div
                          className="w-3 sm:w-4 rounded-t-md bg-emerald-400/90 transition-all"
                          style={{
                            height: `${Math.max(
                              m.income > 0 ? 8 : 0,
                              incHeight
                            )}%`,
                          }}
                        />
                        <div
                          className="w-3 sm:w-4 rounded-t-md bg-rose-400/90 transition-all"
                          style={{
                            height: `${Math.max(
                              m.expense > 0 ? 8 : 0,
                              expHeight
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-f360-muted font-mono">
                        {m.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : dailyBars.length === 0 ? (
          <p className="text-xs text-f360-muted py-10 text-center">
            No cash-flow activity recorded yet.
          </p>
        ) : (
          <div className="h-40 flex flex-wrap items-end justify-between gap-2 pt-4 px-1">
            {dailyBars.map((d) => {
              const incHeight = Math.round((d.income / maxBarValue) * 100);
              const expHeight = Math.round((d.expense / maxBarValue) * 100);
              return (
                <div
                  key={d.date}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <div className="w-full flex items-end justify-center gap-1 h-28">
                    <div
                      title={`Income: ${fmtMoney(d.income)}`}
                      className="w-3 sm:w-4 rounded-t-md bg-emerald-400/90 transition-all"
                      style={{ height: `${Math.max(d.income > 0 ? 8 : 0, incHeight)}%` }}
                    />
                    <div
                      title={`Expense: ${fmtMoney(d.expense)}`}
                      className="w-3 sm:w-4 rounded-t-md bg-rose-400/90 transition-all"
                      style={{ height: `${Math.max(d.expense > 0 ? 8 : 0, expHeight)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-f360-muted font-mono">{d.date}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
