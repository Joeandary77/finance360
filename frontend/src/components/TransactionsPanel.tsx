"use client";

import { useState, useMemo, type FormEvent } from "react";
import {
  Pencil,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  Loader2,
  Receipt,
  Download,
  Upload,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCurrency } from "@/components/CurrencyProvider";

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
  onSaved?: () => Promise<void> | void;
}

interface DraftCsvRow {
  id: string;
  tx_date: string;
  merchant: string;
  category: string;
  kind: "expense" | "income" | "transfer";
  amount: number;
  selected: boolean;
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

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeIsoDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const m = slashMatch[1].padStart(2, "0");
    const d = slashMatch[2].padStart(2, "0");
    const y = slashMatch[3];
    return `${y}-${m}-${d}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function guessCategory(
  merchant: string,
  history: Transaction[]
): string {
  const lower = merchant.toLowerCase();
  const prev = history.find(
    (h) => h.merchant.toLowerCase() === lower && h.category
  );
  if (prev) return prev.category;
  if (/netflix|spotify|anghami|hulu|youtube|icloud|subscription/.test(lower))
    return "Subscriptions";
  if (/uber|lyft|metro|bus|train|fuel|gas|shell|parking/.test(lower))
    return "Transport";
  if (/whole foods|trader joe|grocery|market|supermarket|costco/.test(lower))
    return "Groceries";
  if (/starbucks|coffee|cafe|restaurant|dining|burger|pizza|food/.test(lower))
    return "Food & Dining";
  if (/salary|payroll|wage|payout/.test(lower)) return "Salary";
  if (/amazon|target|mall|shop|store/.test(lower)) return "Shopping";
  return "General";
}

export default function TransactionsPanel({
  userId,
  transactions,
  onUpdate,
  onRemove,
  onSaved,
}: Props) {
  const { format: fmtMoney } = useCurrency();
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

  const [importOpen, setImportOpen] = useState(false);
  const [draftRows, setDraftRows] = useState<DraftCsvRow[]>([]);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [datesOpen, setDatesOpen] = useState(false);
  const [page, setPage] = useState(1);

  const PAGE_SIZE = 10;

  const categories = useMemo(
    () =>
      Array.from(
        new Set(transactions.map((tx) => tx.category))
      ).sort(),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase();

    return transactions
      .filter((tx) => {
        const matchesSearch =
          !query ||
          tx.merchant.toLowerCase().includes(query) ||
          tx.category.toLowerCase().includes(query);

        const matchesType =
          typeFilter === "all" || tx.kind === typeFilter;

        const matchesCategory =
          !categoryFilter || tx.category === categoryFilter;

        const matchesFrom =
          !fromDate || tx.tx_date >= fromDate;

        const matchesTo =
          !toDate || tx.tx_date <= toDate;

        return (
          matchesSearch &&
          matchesType &&
          matchesCategory &&
          matchesFrom &&
          matchesTo
        );
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "oldest":
            return a.tx_date.localeCompare(b.tx_date);

          case "highest":
            return Math.abs(Number(b.amount)) -
              Math.abs(Number(a.amount));

          case "lowest":
            return Math.abs(Number(a.amount)) -
              Math.abs(Number(b.amount));

          default:
            return b.tx_date.localeCompare(a.tx_date);
        }
      });
  }, [
    transactions,
    search,
    typeFilter,
    categoryFilter,
    fromDate,
    toDate,
    sortBy,
  ]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredTransactions.length / PAGE_SIZE)
  );

  const currentPage = Math.min(page, pageCount);

  const visibleTransactions = filteredTransactions.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const hasFilters =
    search !== "" ||
    typeFilter !== "all" ||
    categoryFilter !== "" ||
    fromDate !== "" ||
    toDate !== "" ||
    sortBy !== "newest";

  function resetFilters() {
    setSearch("");
    setTypeFilter("all");
    setCategoryFilter("");
    setFromDate("");
    setToDate("");
    setSortBy("newest");
    setPage(1);
  }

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-semibold text-f360-text">
            Transaction History
          </h2>
          <span className="shrink-0 text-xs text-f360-muted">
            {filteredTransactions.length} of {transactions.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError("");
              setImportOpen((prev) => !prev);
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-f360-border bg-f360-bg px-3 py-1.5 text-xs font-medium text-f360-text hover:bg-f360-surface transition cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-f360-green" />
            Import CSV
          </button>

          <button
            type="button"
            disabled={filteredTransactions.length === 0}
            onClick={() => {
              const header = ["date", "merchant", "category", "kind", "amount"];
              const lines = [
                header.map(csvEscape).join(","),
                ...filteredTransactions.map((tx) =>
                  [
                    tx.tx_date,
                    tx.merchant,
                    tx.category,
                    tx.kind,
                    Number(tx.amount).toFixed(2),
                  ]
                    .map(csvEscape)
                    .join(",")
                ),
              ];
              const csvContent = "\uFEFF" + lines.join("\r\n");
              const blob = new Blob([csvContent], {
                type: "text/csv;charset=utf-8;",
              });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `finance360-transactions-${new Date()
                .toISOString()
                .slice(0, 10)}.csv`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-f360-border bg-f360-bg px-3 py-1.5 text-xs font-medium text-f360-text hover:bg-f360-surface disabled:opacity-40 transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-f360-green" />
            Export CSV
          </button>
        </div>
      </div>

      {importOpen && (
        <div className="rounded-xl border border-f360-border bg-f360-bg p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-f360-text">
                Import Bank or Statement CSV
              </h3>
              <p className="text-xs text-f360-muted">
                Supports columns like date, merchant/description, amount, category, kind
              </p>
            </div>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={importing}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                setImportError("");
                setDraftRows([]);
                if (!file) return;
                const text = await file.text();
                const rawLines = text
                  .replace(/^\uFEFF/, "")
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean);
                if (rawLines.length < 2) {
                  setImportError("CSV must contain a header row and at least one transaction row.");
                  return;
                }
                const headers = splitCsvLine(rawLines[0]).map((h) =>
                  h.toLowerCase()
                );
                const idxDate = headers.findIndex((h) =>
                  ["date", "tx_date", "transaction date", "posted date"].includes(h)
                );
                const idxMerchant = headers.findIndex((h) =>
                  ["merchant", "description", "name", "payee"].includes(h)
                );
                const idxAmount = headers.findIndex((h) =>
                  ["amount", "value", "total"].includes(h)
                );
                const idxCategory = headers.findIndex((h) =>
                  ["category", "cat"].includes(h)
                );
                const idxKind = headers.findIndex((h) =>
                  ["kind", "type"].includes(h)
                );

                if (idxMerchant === -1 || idxAmount === -1) {
                  setImportError("Could not find required merchant/description and amount columns.");
                  return;
                }

                const parsed: DraftCsvRow[] = [];
                for (let i = 1; i < rawLines.length; i++) {
                  const cols = splitCsvLine(rawLines[i]);
                  const mVal = (cols[idxMerchant] || "").trim();
                  const cleanedAmt = Number(
                    (cols[idxAmount] || "").replace(/[^0-9.-]/g, "")
                  );
                  if (!mVal || !Number.isFinite(cleanedAmt) || cleanedAmt === 0) {
                    continue;
                  }
                  const rawKind =
                    idxKind >= 0 ? (cols[idxKind] || "").toLowerCase() : "";
                  const kind: DraftCsvRow["kind"] =
                    rawKind === "income" || rawKind === "credit"
                      ? "income"
                      : rawKind === "transfer"
                      ? "transfer"
                      : rawKind === "expense" || rawKind === "debit"
                      ? "expense"
                      : cleanedAmt > 0
                      ? "income"
                      : "expense";

                  const absAmt = Math.abs(cleanedAmt);
                  const signedAmt = kind === "income" ? absAmt : -absAmt;
                  const catVal =
                    idxCategory >= 0 && cols[idxCategory]?.trim()
                      ? cols[idxCategory].trim()
                      : guessCategory(mVal, transactions);
                  const dateVal =
                    idxDate >= 0 && cols[idxDate]?.trim()
                      ? normalizeIsoDate(cols[idxDate])
                      : new Date().toISOString().slice(0, 10);

                  parsed.push({
                    id: `csv-${i}-${Math.random().toString(36).slice(2, 7)}`,
                    tx_date: dateVal,
                    merchant: mVal,
                    category: catVal,
                    kind,
                    amount: signedAmt,
                    selected: true,
                  });
                }

                if (parsed.length === 0) {
                  setImportError("No valid rows found in CSV.");
                  return;
                }
                setDraftRows(parsed);
              }}
              className="text-xs text-f360-secondary file:mr-2 file:rounded-lg file:border file:border-f360-border file:bg-f360-panel file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-f360-text"
            />
          </div>

          {importError && (
            <p role="alert" className="text-xs text-f360-red">
              {importError}
            </p>
          )}

          {draftRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="max-h-56 overflow-y-auto divide-y divide-f360-border/60 rounded-lg border border-f360-border bg-f360-panel">
                {draftRows.map((row) => (
                  <label
                    key={row.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={importing}
                        onChange={(e) =>
                          setDraftRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { ...item, selected: e.target.checked }
                                : item
                            )
                          )
                        }
                      />
                      <span className="font-medium text-f360-text truncate">
                        {row.merchant}
                      </span>
                      <span className="text-f360-muted shrink-0">
                        · {row.category} · {row.tx_date}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        row.amount < 0 ? "text-f360-red" : "text-f360-green"
                      }`}
                    >
                      {row.amount < 0 ? "-" : "+"}
                      {money(row.amount)}
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => {
                    setDraftRows([]);
                    setImportOpen(false);
                  }}
                  className="rounded-xl border border-f360-border px-3 py-1.5 text-xs text-f360-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    importing || draftRows.filter((r) => r.selected).length === 0
                  }
                  onClick={async () => {
                    const chosen = draftRows.filter((r) => r.selected);
                    if (chosen.length === 0) return;
                    setImporting(true);
                    setImportError("");
                    setError("");
                    setSuccess("");
                    try {
                      const payload = chosen.map((r) => ({
                        user_id: userId,
                        merchant: r.merchant,
                        category: r.category,
                        kind: r.kind,
                        amount: r.amount,
                        tx_date: r.tx_date,
                      }));
                      const { error: insErr } = await supabase
                        .from("transactions")
                        .insert(payload);
                      if (insErr) throw insErr;

                      setDraftRows([]);
                      setImportOpen(false);
                      setSuccess(
                        `Imported ${chosen.length} transaction${
                          chosen.length === 1 ? "" : "s"
                        }.`
                      );
                      if (onSaved) {
                        await onSaved();
                      }
                    } catch {
                      setImportError("Unable to import CSV transactions.");
                    } finally {
                      setImporting(false);
                    }
                  }}
                  className="rounded-xl bg-f360-green px-3.5 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-40"
                >
                  {importing
                    ? "Importing..."
                    : `Import ${draftRows.filter((r) => r.selected).length} selected`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="min-w-0 space-y-2.5 border-b border-f360-border/70 pb-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="search"
            aria-label="Search transactions"
            placeholder="Search merchant or category..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={`${inputStyle} sm:flex-1`}
          />

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className={`${inputStyle} w-full sm:w-40`}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort transactions"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className={`${inputStyle} w-full sm:w-36`}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="highest">Highest amount</option>
              <option value="lowest">Lowest amount</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["all", "All"],
              ["income", "Income"],
              ["expense", "Expenses"],
              ["transfer", "Transfers"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={typeFilter === value}
                onClick={() => {
                  setTypeFilter(value);
                  setPage(1);
                }}
                className={`h-8 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                  typeFilter === value
                    ? "bg-emerald-700 text-white"
                    : "border border-f360-border bg-f360-bg text-f360-secondary hover:bg-f360-surface"
                }`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setDatesOpen((prev) => !prev)}
              className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer ${
                datesOpen || fromDate || toDate
                  ? "border-emerald-500/40 bg-emerald-500/10 text-f360-green"
                  : "border-f360-border bg-f360-bg text-f360-muted hover:text-f360-text"
              }`}
            >
              Date range
            </button>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 px-2 text-xs font-medium text-f360-green hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {(datesOpen || fromDate || toDate) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <label className="min-w-0 space-y-1">
              <span className="text-xs text-f360-muted">From date</span>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className={inputStyle}
              />
            </label>

            <label className="min-w-0 space-y-1">
              <span className="text-xs text-f360-muted">To date</span>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className={inputStyle}
              />
            </label>
          </div>
        )}

        {fromDate && toDate && fromDate > toDate && (
          <p role="alert" className="text-xs text-f360-red">
            The end date must be on or after the start date.
          </p>
        )}
      </div>

      {transactions.length > 0 &&
        filteredTransactions.length === 0 && (
          <div className="rounded-xl border border-dashed border-f360-border p-6 text-center">
            <p className="font-medium text-f360-text">
              No matching transactions
            </p>

            <p className="mt-1 text-sm text-f360-muted">
              Try another search or reset your filters.
            </p>

            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 min-h-11 text-sm font-medium text-f360-green"
            >
              Clear filters
            </button>
          </div>
        )}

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

      <div className="divide-y divide-f360-border/70 rounded-xl border border-f360-border/80 bg-f360-bg overflow-hidden">
        {visibleTransactions.map((tx) => {
          const isIncome = tx.kind === "income";
          const isTransfer = tx.kind === "transfer";
          const isNegative = Number(tx.amount) < 0;

          return (
            <article
              key={tx.id}
              className="group min-w-0 px-3.5 py-2.5 hover:bg-f360-surface/50 transition space-y-2.5"
            >
              <div className="flex items-center gap-3">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isTransfer
                    ? "bg-f360-surface text-f360-muted"
                    : isIncome
                      ? "bg-emerald-500/10 text-f360-green"
                      : "bg-rose-500/10 text-f360-red"
                }`}>
                  {isTransfer ? (
                    <ArrowLeftRight className="h-4 w-4" />
                  ) : isIncome ? (
                    <ArrowUpRight className="h-4 w-4" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-f360-text">
                    {tx.merchant}
                  </p>
                  <p className="truncate text-xs text-f360-muted">
                    {tx.category} · {tx.tx_date}
                  </p>
                </div>

                <span className={`shrink-0 text-sm font-semibold tabular-nums ${
                  isTransfer
                    ? "text-f360-secondary"
                    : isIncome
                      ? "text-f360-green"
                      : "text-f360-red"
                }`}>
                  {isNegative ? "-" : "+"}{money(tx.amount)}
                </span>

                {editing?.id !== tx.id && deletingId !== tx.id && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => startEditing(tx)}
                      aria-label={`Edit ${tx.merchant}`}
                      title="Edit transaction"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-f360-muted hover:bg-f360-surface hover:text-f360-text transition cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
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
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-f360-muted hover:bg-rose-500/10 hover:text-f360-red transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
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
              ) : null}
            </article>
          );
        })}
      </div>

      {filteredTransactions.length > 0 && (
        <div className="space-y-3 border-t border-f360-border pt-4">

          <p className="text-center text-xs text-f360-muted">
            Showing {(currentPage - 1) * PAGE_SIZE + 1}
            {" - "}
            {Math.min(
              currentPage * PAGE_SIZE,
              filteredTransactions.length
            )}
            {" of "}
            {filteredTransactions.length} transactions
          </p>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={currentPage <= 1 || busy}
              onClick={() => {
                setEditing(null);
                setDeletingId(null);
                setError("");
                setPage(currentPage - 1);
              }}
              className="min-h-11 rounded-xl border border-f360-border px-3 text-sm text-f360-secondary disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-xs text-f360-muted">
              {currentPage} / {pageCount}
            </span>

            <button
              type="button"
              disabled={currentPage >= pageCount || busy}
              onClick={() => {
                setEditing(null);
                setDeletingId(null);
                setError("");
                setPage(currentPage + 1);
              }}
              className="min-h-11 rounded-xl border border-f360-border px-3 text-sm text-f360-secondary disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
