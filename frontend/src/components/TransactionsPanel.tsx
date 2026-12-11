"use client";

import { useState, type FormEvent } from "react";
import {
  Pencil,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  Loader2,
  Receipt,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

interface Transaction {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

interface Props {
  userId: string;
  transactions: Transaction[];
  onUpdate: (transaction: Transaction) => void;
  onRemove: (id: string) => void;
}

const inputStyle =
  "w-full min-w-0 min-h-12 rounded-xl border border-f360-input-border bg-f360-bg px-3 py-2 text-base text-f360-text focus:outline-none focus:border-emerald-500 disabled:opacity-50";

const iconButton =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-f360-surface disabled:opacity-40 transition";

const money = (value: number) =>
  Math.abs(Number(value)).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

export default function TransactionsPanel({
  userId,
  transactions,
  onUpdate,
  onRemove,
}: Props) {
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [merchant, setMerchant] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [kind, setKind] =
    useState<Transaction["kind"]>("expense");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function startEditing(tx: Transaction) {
    setEditing(tx);
    setDeletingId(null);
    setMerchant(tx.merchant);
    setCategory(tx.category);
    setAmount(String(Math.abs(Number(tx.amount))));
    setDate(tx.tx_date);
    setKind(tx.kind);
    setError("");
    setSuccess("");
  }

  async function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing || busy) return;

    const numeric = Number(amount);

    setError("");
    setSuccess("");

    if (
      !merchant.trim() ||
      !category.trim() ||
      !date ||
      !amount.trim() ||
      !Number.isFinite(numeric) ||
      numeric <= 0 ||
      numeric > 999999999999.99
    ) {
      setError("Please enter valid transaction details.");
      return;
    }

    const signedAmount =
      kind === "expense" ||
      (kind === "transfer" && Number(editing.amount) < 0)
        ? -numeric
        : numeric;

    setBusy(true);

    try {
      const { data, error } = await supabase
        .from("transactions")
        .update({
          merchant: merchant.trim(),
          category: category.trim(),
          amount: signedAmount,
          kind,
          tx_date: date,
        })
        .eq("id", editing.id)
        .eq("user_id", userId)
        .select("id,merchant,category,amount,kind,tx_date")
        .single();

      if (error || !data) throw new Error("Update failed");

      onUpdate(data as Transaction);
      setEditing(null);
      setSuccess("Transaction updated successfully.");
    } catch {
      setError("Unable to update this transaction. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTransaction(id: string) {
    if (busy || deletingId !== id) return;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const { data, error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id")
        .single();

      if (error || !data) throw new Error("Delete failed");

      onRemove(id);
      setDeletingId(null);
      setSuccess("Transaction deleted successfully.");
    } catch {
      setError("Unable to delete this transaction. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-f360-text">
          Recent Transactions
        </h2>

        <span className="shrink-0 text-xs text-f360-muted">
          {transactions.length} items
        </span>
      </div>

      {success && (
        <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-f360-green">
          {success}
        </p>
      )}

      {transactions.length === 0 && (
        <div className="py-10 text-center">
          <Receipt className="mx-auto h-10 w-10 text-f360-muted" />
          <p className="mt-3 font-medium text-f360-text">
            No transactions yet
          </p>
          <p className="mt-1 text-sm text-f360-muted">
            Add your first income or expense.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {transactions.map((tx) => {
          const isIncome = tx.kind === "income";
          const isTransfer = tx.kind === "transfer";
          const isNegative = Number(tx.amount) < 0;

          return (
            <article
              key={tx.id}
              className="min-w-0 rounded-xl border border-f360-border bg-f360-bg p-3 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isTransfer
                    ? "bg-f360-surface text-f360-muted"
                    : isIncome
                      ? "bg-emerald-500/10 text-f360-green"
                      : "bg-rose-500/10 text-f360-red"
                }`}>
                  {isTransfer ? (
                    <ArrowLeftRight className="h-5 w-5" />
                  ) : isIncome ? (
                    <ArrowUpRight className="h-5 w-5" />
                  ) : (
                    <ArrowDownRight className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-f360-text">
                    {tx.merchant}
                  </p>
                  <p className="mt-1 break-words text-xs text-f360-muted">
                    {tx.category} - {tx.tx_date}
                  </p>
                </div>

                <span className={`shrink-0 text-sm font-semibold ${
                  isTransfer
                    ? "text-f360-secondary"
                    : isIncome
                      ? "text-f360-green"
                      : "text-f360-red"
                }`}>
                  {isNegative ? "-" : "+"}{money(tx.amount)}
                </span>
              </div>

              {editing?.id === tx.id ? (
                <form
                  onSubmit={saveTransaction}
                  className="border-t border-f360-border pt-3 space-y-3"
                >
                  <h3 className="text-sm font-semibold text-f360-text">
                    Edit transaction
                  </h3>

                  <label className="block space-y-1">
                    <span className="text-xs text-f360-muted">Merchant</span>
                    <input
                      required
                      maxLength={150}
                      disabled={busy}
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      className={inputStyle}
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs text-f360-muted">Amount ($)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        required
                        min="0.01"
                        max="999999999999.99"
                        step="0.01"
                        disabled={busy}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className={inputStyle}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-f360-muted">Type</span>
                      <select
                        disabled={busy || editing.kind === "transfer"}
                        value={kind}
                        onChange={(e) =>
                          setKind(e.target.value as Transaction["kind"])
                        }
                        className={inputStyle}
                      >
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                        {editing.kind === "transfer" && (
                          <option value="transfer">Transfer</option>
                        )}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs text-f360-muted">Category</span>
                    <input
                      required
                      maxLength={100}
                      disabled={busy}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={inputStyle}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-f360-muted">Transaction date</span>
                    <input
                      type="date"
                      required
                      disabled={busy}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className={inputStyle}
                    />
                  </label>

                  {error && (
                    <p role="alert" className="text-sm text-f360-red">
                      {error}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditing(null);
                        setError("");
                      }}
                      className="min-h-12 rounded-xl border border-f360-border text-sm text-f360-secondary"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={busy}
                      className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save changes
                    </button>
                  </div>
                </form>
              ) : deletingId === tx.id ? (
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 space-y-3">
                  <p className="text-sm font-medium text-f360-red">
                    Delete this transaction permanently?
                  </p>

                  <p className="text-xs text-f360-muted">
                    Your financial totals will be updated.
                  </p>

                  {error && (
                    <p role="alert" className="text-sm text-f360-red">
                      {error}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setDeletingId(null);
                        setError("");
                      }}
                      className="min-h-11 rounded-xl border border-f360-border text-sm text-f360-secondary"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteTransaction(tx.id)}
                      className="min-h-11 rounded-xl bg-rose-700 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-1 border-t border-f360-border pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEditing(tx)}
                    aria-label={`Edit ${tx.merchant}`}
                    title="Edit transaction"
                    className={`${iconButton} text-f360-muted`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditing(null);
                      setDeletingId(tx.id);
                      setError("");
                      setSuccess("");
                    }}
                    aria-label={`Delete ${tx.merchant}`}
                    title="Delete transaction"
                    className={`${iconButton} text-f360-red`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
