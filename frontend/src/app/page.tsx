"use client";

import { useState } from "react";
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
} from "lucide-react";

type NavTab = "overview" | "transactions" | "scan" | "goals" | "ai";

const KPI_CARDS = [
  {
    label: "Net Worth",
    value: "$24,850.00",
    delta: "+6.4% vs last mo",
    positive: true,
    highlight: true,
  },
  {
    label: "Monthly Income",
    value: "$5,400.00",
    delta: "+3.1% vs last mo",
    positive: true,
    highlight: false,
  },
  {
    label: "Total Spend",
    value: "$2,680.00",
    delta: "-4.2% vs last mo",
    positive: true,
    highlight: false,
  },
  {
    label: "Savings Rate",
    value: "50.4%",
    delta: "+2.8% target",
    positive: true,
    highlight: false,
  },
];

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "transactions", label: "Activity", icon: Receipt },
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "goals", label: "Goals", icon: PiggyBank },
  { id: "ai", label: "AI Co-Pilot", icon: Sparkles },
];

export default function Finance360Page() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [promptInput, setPromptInput] = useState("");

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
              <p className="text-xs text-slate-400">AI Money Workspace</p>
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

        <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-950/50 to-[#141A29] p-4 space-y-2">
          <div className="flex items-center gap-2 text-violet-300 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Multi-Agent Ready</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Ask about SQL spending queries, recurring bills, or receipt insights.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
          {/* Top Header */}
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
                Welcome back
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Track cash flow, scan receipts, and query your finances with AI.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setActiveTab("scan")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#151C2C] hover:bg-[#1C253B] border border-slate-700/70 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 transition"
              >
                <ScanLine className="h-4 w-4 text-emerald-400" />
                <span>Scan Receipt</span>
              </button>
              <button
                onClick={() => setActiveTab("ai")}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-950 transition"
              >
                <Plus className="h-4 w-4" />
                <span>Ask AI</span>
              </button>
            </div>
          </header>

          {/* KPI Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {KPI_CARDS.map((card) => (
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
                  {card.positive ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 text-rose-400" />
                  )}
                  <span>{card.delta}</span>
                </div>
              </div>
            ))}
          </section>

          {/* AI Quick Bar + Workspace Preview */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-2xl bg-[#121826] border border-slate-800/80 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-sm sm:text-base font-semibold text-white">
                    Cash Flow & Insights ({activeTab.toUpperCase()})
                  </h2>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
                  Starter UI
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Next, we&apos;ll connect this dashboard to your Supabase tables (
                <code className="text-slate-300">transactions</code>,{" "}
                <code className="text-slate-300">subscriptions</code>,{" "}
                <code className="text-slate-300">savings_goals</code>) and wire the
                FastAPI multi-agent backend.
              </p>
            </div>

            <div className="rounded-2xl bg-[#121826] border border-slate-800/80 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-violet-300 text-xs font-semibold">
                  <Sparkles className="h-4 w-4" />
                  <span>AI Co-Pilot Prompt</span>
                </div>
                <p className="text-xs text-slate-400">
                  Try asking: &ldquo;How much did I spend on dining last month?&rdquo;
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!promptInput.trim()) return;
                  setActiveTab("ai");
                }}
                className="space-y-2.5"
              >
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="Ask anything about your money..."
                  className="w-full rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-violet-600 hover:bg-violet-500 py-2.5 text-xs sm:text-sm font-semibold text-white transition"
                >
                  Send to AI Agents
                </button>
              </form>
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
