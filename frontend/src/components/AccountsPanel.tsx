"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Wallet, Plus } from "lucide-react";

export interface AccountItem {
  id: string;
  user_id: string;
  name: string;
  type: string;
  balance: number;
  currency?: string;
}

export default function AccountsPanel({
  userId,
  accounts,
  onSaved,
}: {
  userId: string;
  accounts: AccountItem[];
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [accountType, setAccountType] = useState("checking");
  const [adding, setAdding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalBalance = accounts.reduce(
    (sum, acc) => sum + Number(acc.balance || 0),
    0
  );

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    setAdding(true);
    setErrorMsg(null);

    const parsedBalance = balance.trim() === "" ? 0 : Number(balance);

    const { error } = await supabase.from("accounts").insert({
      user_id: userId,
      name: name.trim(),
      type: accountType,
      balance: Number.isFinite(parsedBalance) ? parsedBalance : 0,
    });

    if (error) {
      setErrorMsg(error.message);
      setAdding(false);
      return;
    }

    setName("");
    setBalance("");
    await onSaved();
    setAdding(false);
  }

  return (
    <section className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-f360-green" />
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              Accounts & Balances
            </h2>
            <p className="text-xs text-f360-muted">
              {accounts.length} {accounts.length === 1 ? "account" : "accounts"} in Supabase
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/15 text-f360-green border border-emerald-500/30 self-start sm:self-auto">
          Total: ${totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      </div>

      <form onSubmit={handleAddAccount} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Account name (e.g. Main Checking)"
          className="flex-1 rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
        />
        <select
          value={accountType}
          onChange={(e) => setAccountType(e.target.value)}
          className="sm:w-36 rounded-xl bg-f360-bg border border-f360-input-border/80 px-3 py-2 text-sm text-f360-text focus:outline-none focus:border-emerald-500"
        >
          <option value="checking">Checking</option>
          <option value="savings">Savings</option>
          <option value="cash">Cash</option>
          <option value="credit">Credit</option>
        </select>
        <input
          type="number"
          step="0.01"
          value={balance}
          onChange={(e) => setBalance(e.target.value)}
          placeholder="Balance ($)"
          className="sm:w-36 rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text placeholder:text-f360-muted focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 transition"
        >
          <Plus className="h-4 w-4" />
          <span>{adding ? "Adding..." : "Add Account"}</span>
        </button>
      </form>

      {errorMsg && (
        <p className="text-xs text-f360-red">Error: {errorMsg}</p>
      )}

      {accounts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="flex items-center justify-between rounded-xl bg-f360-bg border border-f360-border/80 px-3.5 py-2.5"
            >
              <div>
                <p className="text-sm font-medium text-f360-text">{acc.name}</p>
                {acc.type && (
                  <p className="text-[11px] text-f360-muted capitalize">{acc.type}</p>
                )}
              </div>
              <span className="text-sm font-semibold text-f360-green">
                ${Number(acc.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
