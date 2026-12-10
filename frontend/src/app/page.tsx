"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import AuthCard from "@/components/AuthCard";
import {
  LayoutDashboard,
  Receipt,
  ScanLine,
  PiggyBank,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  LogOut,
  Database,
} from "lucide-react";

type NavTab = "overview" | "transactions" | "scan" | "goals" | "ai";

interface TransactionRow {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

interface GoalRow {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  accent_color: string | null;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "transactions", label: "Activity", icon: Receipt },
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "goals", label: "Goals", icon: PiggyBank },
  { id: "ai", label: "AI Co-Pilot", icon: Sparkles },
];

export default function Finance360Page() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [busy, setBusy] = useState(false);

  // Quick-add transaction form
  const [merchant, setMerchant] = useState("");
  const [category, setCategory] = useState("Food & Dining");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    const [txRes, goalRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("id, merchant, category, amount, kind, tx_date")
        .order("tx_date", { ascending: false })
        .limit(25),
      supabase
        .from("savings_goals")
        .select("id, title, target_amount, current_amount, accent_color")
        .order("created_at", { ascending: true }),
    ]);

    if (txRes.data) setTransactions(txRes.data as TransactionRow[]);
    if (goalRes.data) setGoals(goalRes.data as GoalRow[]);
  }, [user]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const metrics = useMemo(() => {
    let income = 0;
    let spend = 0;
    for (const tx of transactions) {
      const val = Number(tx.amount);
      if (tx.kind === "income") income += Math.abs(val);
      if (tx.kind === "expense") spend += Math.abs(val);
    }
    const net = income - spend;
    const savingsRate = income > 0 ? Math.max(0, ((income - spend) / income) * 100) : 0;
    return { income, spend, net, savingsRate };
  }, [transactions]);

  async function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !merchant.trim() || !amount) return;
    setBusy(true);

    const numeric = Math.abs(parseFloat(amount));
    const signedAmount = kind === "expense" ? -numeric : numeric;

    await supabase.from("transactions").insert({
      user_id: user.id,
      merchant: merchant.trim(),
      category,
      amount: signedAmount,
      kind,
    });

    setMerchant("");
    setAmount("");
    await loadWorkspace();
    setBusy(false);
  }

  async function handleSeedDemoData() {
    if (!user) return;
    setBusy(true);

    await supabase.from("transactions").insert([
      { user_id: user.id, merchant: "TechCorp Payroll", category: "Salary", amount: 5400, kind: "income" },
      { user_id: user.id, merchant: "Whole Foods Market", category: "Groceries", amount: -142.8, kind: "expense" },
      { user_id: user.id, merchant: "Spotify Duo", category: "Subscriptions", amount: -16.99, kind: "expense" },
      { user_id: user.id, merchant: "Blue Bottle Coffee", category: "Food & Dining", amount: -18.5, kind: "expense" },
      { user_id: user.id, merchant: "City Metro Pass", category: "Transport", amount: -85.0, kind: "expense" },
    ]);

    await supabase.from("savings_goals").insert([
      { user_id: user.id, title: "Emergency Fund", target_amount: 10000, current_amount: 6400, accent_color: "#10B981" },
      { user_id: user.id, title: "Tokyo Trip", target_amount: 3500, current_amount: 1850, accent_color: "#8B5CF6" },
    ]);

    await loadWorkspace();
    setBusy(false);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center text-sm text-slate-400">
        Loading Finance360...
      </div>
    );
  }

  if (!user) {
    return <AuthCard />;
  }

  const kpiCards = [
    {
      label: "Net Cash Flow",
      value: `$${metrics.net.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: "Live from Supabase",
      highlight: true,
    },
    {
      label: "Monthly Income",
      value: `$${metrics.income.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: "Recorded inflows",
      highlight: false,
    },
    {
      label: "Total Spend",
      value: `$${metrics.spend.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: "Recorded outflows",
      highlight: false,
    },
    {
      label: "Savings Rate",
      value: `${metrics.savingsRate.toFixed(1)}%`,
      sub: "Income retained",
      highlight: false,
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:justify-between border-r border-slate-800/80 bg-[#0E131D] p-5">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
              360
            </div>
            <div>
              <p className="font-semibold tracking-tight text-white">Finance360</p>
              <p className="text-xs text-slate-400 truncate max-w-[150px]">{user.email}</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          onClick={() => supabase.auth.signOut()}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#121826] hover:bg-slate-800/70 py-2.5 text-xs font-medium text-slate-300 transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
                Financial Overview
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Connected to Supabase Postgres with user-scoped RLS.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {transactions.length === 0 && (
                <button
                  onClick={handleSeedDemoData}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition"
                >
                  <Database className="h-4 w-4" />
                  <span>Seed Demo Data</span>
                </button>
              )}
              <button
                onClick={() => setActiveTab("scan")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#151C2C] hover:bg-[#1C253B] border border-slate-700/70 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 transition"
              >
                <ScanLine className="h-4 w-4 text-emerald-400" />
                <span>Scan Receipt</span>
              </button>
              <button
                onClick={() => supabase.auth.signOut()}
                className="md:hidden inline-flex items-center gap-1.5 rounded-xl bg-[#151C2C] border border-slate-700/70 px-3 py-2 text-xs text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          {/* KPI Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className={`rounded-2xl p-4 border transition ${
                  card.highlight
                    ? "bg-gradient-to-br from-emerald-500/20 via-[#131B2E] to-[#121826] border-emerald-500/40"
                    : "bg-[#121826] border-slate-800/80"
                }`}
              >
                <p className="text-xs font-medium text-slate-400">{card.label}</p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                  {card.value}
                </p>
                <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>{card.sub}</span>
                </div>
              </div>
            ))}
          </section>

          {/* Quick Add + Recent Transactions & Goals */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Quick Add Transaction */}
            <div className="rounded-2xl bg-[#121826] border border-slate-800/80 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Log Transaction
                </h2>
              </div>
              <form onSubmit={handleAddTransaction} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {(["expense", "income"] as const).map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setKind(t)}
                      className={`py-2 rounded-xl text-xs font-semibold capitalize border transition ${
                        kind === t
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : "bg-[#0B0E14] border-slate-800 text-slate-400"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="Merchant (e.g. Trader Joe's)"
                  className="w-full rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Amount ($)"
                    className="w-full rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option>Food & Dining</option>
                    <option>Groceries</option>
                    <option>Transport</option>
                    <option>Subscriptions</option>
                    <option>Shopping</option>
                    <option>Salary</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 transition"
                >
                  {busy ? "Saving..." : "Save to Supabase"}
                </button>
              </form>
            </div>

            {/* Recent Activity */}
            <div className="rounded-2xl bg-[#121826] border border-slate-800/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Recent Transactions
                </h2>
                <span className="text-xs text-slate-400">{transactions.length} items</span>
              </div>
              {transactions.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No transactions yet. Add one or click &ldquo;Seed Demo Data&rdquo;.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {transactions.map((tx) => {
                    const isIncome = tx.kind === "income";
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between rounded-xl bg-[#0B0E14] border border-slate-800/80 px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-white">{tx.merchant}</p>
                          <p className="text-xs text-slate-400">
                            {tx.category} · {tx.tx_date}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-semibold inline-flex items-center gap-1 ${
                            isIncome ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {isIncome ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          ${Math.abs(Number(tx.amount)).toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Savings Goals */}
            <div className="rounded-2xl bg-[#121826] border border-slate-800/80 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-violet-400" />
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Savings Goals
                </h2>
              </div>
              {goals.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No savings goals yet. Seed demo data or create one via AI Co-Pilot next!
                </p>
              ) : (
                <div className="space-y-3">
                  {goals.map((g) => {
                    const pct = Math.min(
                      100,
                      Math.round((Number(g.current_amount) / Number(g.target_amount)) * 100)
                    );
                    return (
                      <div
                        key={g.id}
                        className="rounded-xl bg-[#0B0E14] border border-slate-800/80 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">{g.title}</span>
                          <span className="text-slate-400">
                            ${Number(g.current_amount).toLocaleString()} / $
                            {Number(g.target_amount).toLocaleString()}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-400 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0E131D]/95 backdrop-blur border-t border-slate-800/90 px-2 py-1.5">
        <div className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition ${
                  active ? "text-emerald-400 bg-emerald-500/10" : "text-slate-400"
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
