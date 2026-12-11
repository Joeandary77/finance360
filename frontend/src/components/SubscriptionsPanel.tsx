"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Repeat, Plus } from "lucide-react";

interface TransactionItem {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

export default function SubscriptionsPanel({
  userId,
  transactions,
  onSaved,
}: {
  userId: string;
  transactions: TransactionItem[];
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [monthlyCost, setMonthlyCost] = useState("");
  const [adding, setAdding] = useState(false);

  const subscriptions = useMemo(() => {
    return transactions.filter(
      (t) => t.kind === "expense" && t.category.toLowerCase() === "subscriptions"
    );
  }, [transactions]);

  const monthlyTotal = useMemo(() => {
    return subscriptions.reduce((acc, s) => acc + Math.abs(Number(s.amount)), 0);
  }, [subscriptions]);

  async function handleAddSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !monthlyCost) return;
    setAdding(true);

    await supabase.from("transactions").insert({
      user_id: userId,
      merchant: name.trim(),
      category: "Subscriptions",
      amount: -Math.abs(parseFloat(monthlyCost)),
      kind: "expense",
    });

    setName("");
    setMonthlyCost("");
    await onSaved();
    setAdding(false);
  }

  return (
    <section className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Repeat className="h-4 w-4 text-f360-purple" />
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              Recurring Subscriptions
            </h2>
            <p className="text-xs text-f360-muted">
              Tracked from your Subscriptions category · Est. Annual: $
              {(monthlyTotal * 12).toFixed(2)}
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-violet-500/15 text-f360-purple border border-violet-500/30 self-start sm:self-auto">
          ${monthlyTotal.toFixed(2)} / mo
        </span>
      </div>

      <form onSubmit={handleAddSubscription} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Service (e.g. Netflix, iCloud+)"
          className="flex-1 rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-violet-500"
        />
        <input
          type="number"
          step="0.01"
          required
          value={monthlyCost}
          onChange={(e) => setMonthlyCost(e.target.value)}
          placeholder="Monthly ($)"
          className="sm:w-36 rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs sm:text-sm font-semibold text-f360-on-violet transition"
        >
          <Plus className="h-4 w-4" />
          <span>{adding ? "Adding..." : "Add Sub"}</span>
        </button>
      </form>

      {subscriptions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {subscriptions.map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between rounded-xl bg-f360-bg border border-f360-border/80 px-3.5 py-2.5"
            >
              <div>
                <p className="text-sm font-medium text-f360-text">{sub.merchant}</p>
                <p className="text-[11px] text-f360-muted">Billed · {sub.tx_date}</p>
              </div>
              <span className="text-sm font-semibold text-f360-purple">
                ${Math.abs(Number(sub.amount)).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
