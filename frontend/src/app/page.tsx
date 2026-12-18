"use client";

import ThemeToggle from "@/components/ThemeToggle";
import ProfilePanel from "@/components/ProfilePanel";
import { CurrencyProvider, useCurrency } from "@/components/CurrencyProvider";
import GoalsPanel from "@/components/GoalsPanel";
import TransactionsPanel from "@/components/TransactionsPanel";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { getAuthHeaders, getApiError } from "@/lib/api-auth";
import AuthCard from "@/components/AuthCard";
import ReceiptScanner from "@/components/ReceiptScanner";
import FinanceCharts from "@/components/FinanceCharts";
import SubscriptionsPanel from "@/components/SubscriptionsPanel";
import BudgetsPanel from "@/components/BudgetsPanel";
import UpcomingBillsBanner from "@/components/UpcomingBillsBanner";
import {
  LayoutDashboard,
  Receipt,
  ScanLine,
  PiggyBank,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Database,
  Send,
  Bot,
  ArrowUp,
  X,
  LogOut,
} from "lucide-react";

type NavTab = "overview" | "transactions" | "scan" | "goals" | "ai" | "profile";

interface TransactionRow {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
  currency?: string;
}

interface GoalRow {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  accent_color: string | null;
  target_date: string | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  agent_used?: string;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "transactions", label: "Activity", icon: Receipt },
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "goals", label: "Goals", icon: PiggyBank },
  { id: "ai", label: "AI Co-Pilot", icon: Sparkles },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function Finance360Workspace() {
  const { format: fmtMoney, convert: convMoney, currency: displayCurrency } = useCurrency();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setShowScrollTop(window.scrollY > 220);
    }
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [workspaceError, setWorkspaceError] = useState("");
  const workspaceRequest = useRef(0);

  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [workspaceVersion, setWorkspaceVersion] = useState(0);

  // Quick-add transaction form
  const [merchant, setMerchant] = useState("");
  const [category, setCategory] = useState("Food & Dining");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");

  // AI Co-Pilot state
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatCloseRef = useRef<HTMLButtonElement>(null);
  const chatLauncherRef = useRef<HTMLElement | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  function openChat() {
    chatLauncherRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    setChatOpen(true);
  }

  const closeChat = useCallback(() => {
    setChatOpen(false);

    requestAnimationFrame(() => {
      chatLauncherRef.current?.focus();
    });
  }, []);

  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatSlow, setChatSlow] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      agent_used: "general_finance",
      content:
        "Ask me about your spending by category, create a savings goal (e.g. \"Save $2,000 for Japan Trip\"), or save a budget memory.",
    },
  ]);

  useEffect(() => {
    const container = chatScrollRef.current;

    if (container && chatOpen) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, chatSending, chatOpen]);

  useEffect(() => {
    if (!chatOpen) return;

    chatCloseRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeChat();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [chatOpen, closeChat]);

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
    const requestId = ++workspaceRequest.current;

    if (!user) return;

    const userId = user.id;

    async function fetchAllTransactions() {
      const batchSize = 500;
      const allTransactions: TransactionRow[] = [];
      let offset = 0;

      while (true) {
        const { data, error } = await supabase
          .from("transactions")
          .select("id, merchant, category, amount, kind, tx_date, currency")
          .eq("user_id", userId)
          .order("tx_date", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + batchSize - 1);

        if (error) {
          throw new Error(error.message);
        }

        if (!data || data.length === 0) break;

        allTransactions.push(...(data as TransactionRow[]));
        offset += data.length;
      }

      return allTransactions;
    }

    try {
      const [allTransactions, goalRes] = await Promise.all([
        fetchAllTransactions(),
        supabase
          .from("savings_goals")
          .select("id, title, target_amount, current_amount, accent_color, target_date")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
      ]);

      if (requestId !== workspaceRequest.current) return;

      setTransactions(allTransactions);

      if (goalRes.error) {
        setWorkspaceError(
          "Unable to refresh your savings goals."
        );
      } else {
        setGoals((goalRes.data || []) as GoalRow[]);
        setWorkspaceError("");
      }

    } catch {
      if (requestId !== workspaceRequest.current) return;

      setWorkspaceError(
        "Unable to refresh your financial data. Please try again."
      );
    }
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

  async function handleSendPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !chatInput.trim() || chatSending) return;

    const text = chatInput.trim();
    setChatInput("");
    setChatSending(true);

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);

    const controller = new AbortController();
    const coldStartTimer = window.setTimeout(() => {
      setChatSlow(true);
    }, 5000);
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, 65000);

    try {
      const res = await fetch(`${API_URL}/ai/chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders(user.id)),
        },
        body: JSON.stringify({ user_id: user.id, message: text }),
      });
      if (!res.ok) {
        throw new Error(
          await getApiError(res, "Unable to process your message")
        );
      }

      const json = await res.json();

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: json.reply || "No response returned.",
          agent_used: json.agent_used,
        },
      ]);

      if (json.agent_used === "action_tool") {
        await loadWorkspace();
        setWorkspaceVersion((v) => v + 1);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: "assistant",
          agent_used: "general_finance",
          content: isAbort
            ? "The server took too long to respond (Render free tier may still be waking up). Please send your message again."
            : err instanceof TypeError
              ? "Could not connect to the API. Please try again."
              : err instanceof Error
                ? err.message
                : "An unexpected error occurred.",
        },
      ]);
    } finally {
      window.clearTimeout(coldStartTimer);
      window.clearTimeout(timeoutId);
      setChatSlow(false);
      setChatSending(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-f360-bg flex items-center justify-center text-sm text-f360-muted">
        Loading Finance360...
      </div>
    );
  }

  if (!user) {
    return <AuthCard />;
  }

  const pageDetails: Record<NavTab, {
    title: string;
    subtitle: string;
  }> = {
    overview: {
      title: "Financial Overview",
      subtitle: "Your money, at a glance.",
    },
    transactions: {
      title: "Activity",
      subtitle: "Track and manage your transactions.",
    },
    scan: {
      title: "Receipt Scanner",
      subtitle: "Turn your receipts into transactions.",
    },
    goals: {
      title: "Savings Goals",
      subtitle: "Track your progress toward your goals.",
    },
    profile: {
      title: "My Profile",
      subtitle: "Manage your Finance360 account.",
    },
    ai: {
      title: "AI Co-Pilot",
      subtitle: "Your personal finance assistant.",
    },
  };

  const kpiCards = [
    {
      label: "Net Cash Flow",
      value: fmtMoney(metrics.net, "USD"),
      sub: `Net recorded cash flow (${displayCurrency})`,
      highlight: true,
    },
    {
      label: "Total Income",
      value: fmtMoney(metrics.income, "USD"),
      sub: "Recorded inflows",
      highlight: false,
    },
    {
      label: "Total Spend",
      value: fmtMoney(metrics.spend, "USD"),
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
    <div className="min-h-screen bg-f360-bg text-f360-text flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen md:flex-col md:justify-start border-r border-f360-border/80 bg-f360-nav p-5">
        <div className="space-y-8">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            aria-label="Finance360 Home"
            title="Go to Overview"
            className="flex w-full items-center gap-2.5 rounded-xl text-left hover:opacity-80 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-emerald-500 transition cursor-pointer"
          >
            <span className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-f360-green font-bold">
              360
            </span>
            <span className="min-w-0">
              <span className="block font-semibold tracking-tight text-f360-text">Finance360</span>
              <span className="block text-xs text-f360-muted truncate max-w-[150px]">{user.email}</span>
            </span>
          </button>

          <nav className="space-y-1.5">
            {NAV_ITEMS.filter((item) => item.id !== "ai").map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? "bg-emerald-500/15 text-f360-green border border-emerald-500/30"
                      : "text-f360-muted hover:text-f360-text hover:bg-f360-surface/60"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>


      </aside>

      {/* Sticky Mobile Brand Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-f360-border/80 bg-f360-nav/95 backdrop-blur px-4 py-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab("overview");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          aria-label="Finance360 Home"
          className="inline-flex items-center gap-2 text-left hover:opacity-85 transition cursor-pointer"
        >
          <span className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-xs font-bold text-f360-green">
            360
          </span>
          <span className="font-semibold tracking-tight text-f360-text">Finance360</span>
        </button>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            aria-label="Open profile"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-f360-border bg-emerald-500/10 text-xs font-semibold text-f360-green"
          >
            {((user?.user_metadata?.full_name || user?.email || "JA").trim().split(" ").map((part: string) => part[0]).join("").slice(0, 2).toUpperCase() || "JA")}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-28">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-f360-text">{pageDetails[activeTab].title}</h1>

              <p className="mt-1 text-xs sm:text-sm text-f360-muted">{pageDetails[activeTab].subtitle}</p>
            </div>

            <div className="hidden sm:flex shrink-0 items-center gap-2">
              <ThemeToggle />

              <button
                type="button"
                onClick={() => setActiveTab("profile")}
                aria-label="Open my profile"
                aria-pressed={activeTab === "profile"}
                title="My Profile"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-f360-green hover:bg-emerald-500/20 active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-500 transition"
              >
                <span className="text-sm font-semibold">
                  {(user.email?.split("@")[0] || "U")
                    .split(/[._-]+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase())
                    .join("") || "U"}
                </span>
              </button>
            </div>
          </header>

          {workspaceError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3"
            >
              <p className="text-sm text-f360-red">
                {workspaceError}
              </p>

              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="min-h-11 rounded-lg border border-f360-border px-3 text-sm font-medium text-f360-text"
              >
                Retry
              </button>
            </div>
          )}


          {transactions.length === 0 && activeTab === "overview" && (
            <button
              type="button"
              onClick={handleSeedDemoData}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-f360-border bg-f360-panel px-4 py-2 text-sm font-medium text-f360-purple hover:bg-f360-surface disabled:opacity-50 transition"
            >
              <Database className="h-4 w-4" />
              Seed Demo Data
            </button>
          )}

          {/* KPI Grid */}
          {activeTab === "overview" && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className={`rounded-2xl p-4 border transition ${
                  card.highlight
                    ? "bg-gradient-to-br from-emerald-500/20 via-f360-highlight to-f360-panel border-emerald-500/40"
                    : "bg-f360-panel border-f360-border/80"
                }`}
              >
                <p className="text-xs font-medium text-f360-muted">{card.label}</p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-f360-text">
                  {card.value}
                </p>
                <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-f360-green">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>{card.sub}</span>
                </div>
              </div>
            ))}
          </section>
          )}

          {activeTab === "profile" ? (
            <ProfilePanel
              user={user}
              transactionCount={transactions.length}
              goalCount={goals.length}
              onBack={() => setActiveTab("overview")}
              onSignedOut={() => {
                setChatOpen(false);
                setActiveTab("overview");
                setTransactions([]);
                setGoals([]);
                setChatInput("");
              }}
            />
          ) : activeTab === "scan" ? (
            <ReceiptScanner userId={user.id} onSaved={loadWorkspace} />
          ) : (
            
            /* Financial Workspace */
            <div className="min-w-0 space-y-4">

              {activeTab === "overview" && (
                <div className="min-w-0 space-y-4">
                  <UpcomingBillsBanner
                    userId={user.id}
                    transactions={transactions}
                    onSaved={loadWorkspace}
                  />
                  <FinanceCharts transactions={transactions} userId={user.id} />
                  <BudgetsPanel key={`${user.id}-${workspaceVersion}`} userId={user.id} transactions={transactions} />
              <SubscriptionsPanel
                userId={user.id}
                transactions={transactions}
                onSaved={loadWorkspace}
              />
                </div>
              )}

              {activeTab === "transactions" && (
                <section className="grid min-w-0 grid-cols-1 items-start lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4 pb-24">
                  {/* Quick Add Transaction */}
              <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-4 sm:p-5 space-y-3.5 lg:sticky lg:top-6">
                <div className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-f360-green" />
                  <h2 className="text-sm sm:text-base font-semibold text-f360-text">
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
                            ? "bg-emerald-500/15 border-emerald-500/40 text-f360-green"
                            : "bg-f360-bg border-f360-border text-f360-muted"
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
                    className="w-full rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Amount ($)"
                      className="w-full rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2.5 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
                    />
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl bg-f360-bg border border-f360-input-border/80 px-3 py-2.5 text-sm text-f360-text focus:outline-none focus:border-emerald-500"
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
                    {busy ? "Saving..." : "Save transaction"}
                  </button>
                </form>
              </div>
                  <TransactionsPanel
                    key={user.id}
                    userId={user.id}
                    transactions={transactions}
                    onUpdate={(updated) => {
                      setTransactions((previous) =>
                        previous
                          .map((tx) =>
                            tx.id === updated.id ? updated : tx
                          )
                          .sort((a, b) =>
                            b.tx_date.localeCompare(a.tx_date)
                          )
                      );
                      void loadWorkspace();
                    }}
                    onRemove={(id) => {
                      setTransactions((previous) =>
                        previous.filter((tx) => tx.id !== id)
                      );
                      void loadWorkspace();
                    }}
                    onSaved={loadWorkspace}
                  />
                </section>
              )}

              {activeTab === "goals" && (
                <section className="min-w-0 space-y-4">
                  <GoalsPanel
                    key={user.id}
                    userId={user.id}
                    goals={goals}
                    onUpsert={(savedGoal) => {
                      setGoals((previous) => {
                        const exists = previous.some(
                          (goal) => goal.id === savedGoal.id
                        );

                        return exists
                          ? previous.map((goal) =>
                              goal.id === savedGoal.id
                                ? savedGoal
                                : goal
                            )
                          : [...previous, savedGoal];
                      });
                    }}
                    onRemove={(id) => {
                      setGoals((previous) =>
                        previous.filter((goal) => goal.id !== id)
                      );
                    }}
                  />
                </section>
              )}

            </div>
          )}
        </div>
      </main>

      {/* Floating AI Co-Pilot */}
      {chatOpen && (
        <section
          id="finance360-floating-chat"
          role="dialog"
          aria-labelledby="finance360-chat-title"
          className="fixed inset-x-3 bottom-[calc(5rem_+_env(safe-area-inset-bottom))] z-40 flex h-[min(36rem,calc(100dvh_-_6rem_-_env(safe-area-inset-bottom)))] min-w-0 flex-col overflow-hidden rounded-3xl border border-f360-border bg-f360-panel shadow-2xl md:left-auto md:right-6 md:bottom-24 md:w-[420px] md:h-[min(36rem,calc(100dvh_-_7rem))]"
        >
          {/* Chat header */}
          <div className="flex shrink-0 items-center gap-3 bg-gradient-to-r from-emerald-800 to-emerald-700 p-4 text-white">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 border border-white/20">
              <Bot className="h-7 w-7" />
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="finance360-chat-title"
                className="text-sm font-semibold"
              >
                Finance360 AI
              </h2>

              <p className="mt-0.5 text-xs text-emerald-100">
                Your personal finance assistant
              </p>
            </div>

            <button
              ref={chatCloseRef}
              type="button"
              onClick={closeChat}
              aria-label="Close AI chat"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Chat messages */}
          <div
            ref={chatScrollRef}
            role="log"
            aria-label="Conversation"
            aria-live="polite"
            className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-2 ${
                  msg.role === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-f360-green">
                    <Bot className="h-5 w-5" />
                  </div>
                )}

                <div
                  className={`min-w-0 max-w-[85%] rounded-2xl px-3.5 py-3 ${
                    msg.role === "user"
                      ? "rounded-tr-sm bg-f360-chat-user"
                      : "rounded-tl-sm bg-f360-bg border border-f360-border"
                  }`}
                >
                  <p className="text-[11px] font-medium text-f360-muted mb-1">
                    {msg.role === "user" ? "You" : "Finance360 AI"}
                  </p>

                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed text-f360-text">
                    {msg.content}
                  </p>
                </div>
              </div>
            ))}

            {chatSending && (
              <div
                role="status"
                className="flex items-center gap-2 text-sm text-f360-muted"
              >
                <Bot className="h-5 w-5 text-f360-green" />

                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" />
                  <span className="h-2 w-2 animate-bounce [animation-delay:150ms] rounded-full bg-emerald-500" />
                  <span className="h-2 w-2 animate-bounce [animation-delay:300ms] rounded-full bg-emerald-500" />
                </div>

                {chatSlow ? "Waking up server (cold start)..." : "Thinking..."}
              </div>
            )}
          </div>

          {/* Suggested prompts */}
          {messages.length <= 1 && (
            <div className="flex shrink-0 flex-wrap gap-2 px-4 pb-3">
              {[
                {
                  label: "My spending",
                  prompt: "What is my total spend?"
                },
                {
                  label: "Categories",
                  prompt: "Show spending by category"
                },
                {
                  label: "Saved rules",
                  prompt: "What are my saved rules?"
                }
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setChatInput(item.prompt)}
                  className="min-h-11 rounded-full border border-f360-border bg-f360-bg px-3 text-xs font-medium text-f360-secondary hover:bg-f360-surface transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Chat composer */}
          <form
            onSubmit={handleSendPrompt}
            className="flex shrink-0 items-center gap-2 border-t border-f360-border p-3"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              aria-label="Message Finance360 AI"
              placeholder="Ask me anything..."
              autoComplete="off"
              className="min-h-12 min-w-0 flex-1 rounded-xl border border-f360-input-border bg-f360-bg px-3 text-base text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              aria-label="Send message"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 transition"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        </section>
      )}

      {/* Floating AI Co-Pilot Toggle Button */}
      <button
        type="button"
        onClick={chatOpen ? closeChat : openChat}
        aria-label={chatOpen ? "Close AI chat" : "Open AI chat"}
        aria-expanded={chatOpen}
        title="Finance360 AI"
        className={`fixed bottom-[calc(5.5rem_+_env(safe-area-inset-bottom))] right-4 md:bottom-6 md:right-6 z-40 h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-xl shadow-emerald-900/20 hover:scale-105 active:scale-95 transition cursor-pointer ${
          chatOpen ? "hidden md:flex" : "flex"
        }`}
      >
        {chatOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <Bot className="h-8 w-8" strokeWidth={1.8} />
        )}
      </button>

      {/* Floating Scroll-to-Top Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-[calc(9.5rem_+_env(safe-area-inset-bottom))] right-4 md:bottom-24 md:right-7 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-f360-border bg-f360-panel/95 text-f360-text shadow-lg backdrop-blur hover:border-emerald-500/50 hover:text-f360-green transition cursor-pointer"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}


      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-f360-nav/95 backdrop-blur border-t border-f360-border/90 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.filter((item) => item.id !== "ai").map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-12 py-1.5 rounded-xl text-[11px] font-medium transition ${
                  active ? "text-f360-green bg-emerald-500/10" : "text-f360-muted"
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

export default function Finance360Page() {
  const [initialCurrency, setInitialCurrency] = useState<string>("USD");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const pref = data?.user?.user_metadata?.preferred_currency;
      if (typeof pref === "string" && pref) {
        setInitialCurrency(pref);
      }
    });
  }, []);

  return (
    <CurrencyProvider initialCurrency={initialCurrency}>
      <Finance360Workspace />
    </CurrencyProvider>
  );
}
