"use client";

import { useMemo } from "react";
import { PieChart, BarChart3 } from "lucide-react";

interface TransactionItem {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Food & Dining": "#10B981",
  Groceries: "#34D399",
  Transport: "#38BDF8",
  Subscriptions: "#8B5CF6",
  Shopping: "#F59E0B",
  General: "#94A3B8",
};

export default function FinanceCharts({
  transactions,
}: {
  transactions: TransactionItem[];
}) {
  const { categories, totalSpend, dailyBars } = useMemo(() => {
    const catMap = new Map<string, number>();
    let spendSum = 0;

    // Group last 7 distinct dates for cash-flow bars
    const dayMap = new Map<string, { income: number; expense: number }>();

    for (const tx of transactions) {
      const amt = Math.abs(Number(tx.amount));
      const day = tx.tx_date || "Unknown";
      const existing = dayMap.get(day) || { income: 0, expense: 0 };

      if (tx.kind === "expense") {
        spendSum += amt;
        catMap.set(tx.category, (catMap.get(tx.category) || 0) + amt);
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
        pct: spendSum > 0 ? (value / spendSum) * 100 : 0,
        color: CATEGORY_COLORS[name] || "#6366F1",
      }))
      .sort((a, b) => b.value - a.value);

    const sortedDays = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([date, vals]) => ({
        date: date.slice(5), // MM-DD
        ...vals,
      }));

    return { categories: sortedCats, totalSpend: spendSum, dailyBars: sortedDays };
  }, [transactions]);

  // Build SVG donut segments
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  const maxBarValue = useMemo(() => {
    let max = 100;
    for (const d of dailyBars) {
      if (d.income > max) max = d.income;
      if (d.expense > max) max = d.expense;
    }
    return max;
  }, [dailyBars]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Spending by Category Donut */}
      <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-f360-green" />
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              Actual Spending by Category
            </h2>
          </div>
          <span className="text-xs text-f360-muted">
            Total: ${totalSpend.toFixed(2)}
          </span>
        </div>

        {categories.length === 0 ? (
          <p className="text-xs text-f360-muted py-10 text-center">
            Log or scan an expense to see category distribution.
          </p>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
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
                <span className="text-[11px] text-f360-muted">Top Spend</span>
                <span className="text-xs font-bold text-f360-text max-w-[78px] truncate">
                  {categories[0]?.name}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2">
              {categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-f360-secondary font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="text-f360-muted">
                      ${cat.value.toFixed(2)} ({cat.pct.toFixed(0)}%)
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

      {/* Income vs Expense Cash Flow Bars */}
      <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-f360-purple" />
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              Cash Flow by Date
            </h2>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-f360-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Income
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-400" /> Expense
            </span>
          </div>
        </div>

        {dailyBars.length === 0 ? (
          <p className="text-xs text-f360-muted py-10 text-center">
            No cash-flow activity recorded yet.
          </p>
        ) : (
          <div className="h-40 flex items-end justify-between gap-2 pt-4 px-1">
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
                      title={`Income: $${d.income.toFixed(2)}`}
                      className="w-3 sm:w-4 rounded-t-md bg-emerald-400/90 transition-all"
                      style={{ height: `${Math.max(d.income > 0 ? 8 : 0, incHeight)}%` }}
                    />
                    <div
                      title={`Expense: $${d.expense.toFixed(2)}`}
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
