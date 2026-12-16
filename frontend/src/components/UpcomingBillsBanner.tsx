"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BellRing, CheckCircle2, CreditCard } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCurrency } from "@/components/CurrencyProvider";

type BillingCycle = "weekly" | "monthly" | "yearly" | string;

interface SubscriptionRow {
  id: string;
  name: string;
  amount: number;
  billing_cycle: BillingCycle;
  next_billing_date: string | null;
  category: string;
  is_active: boolean;
}

interface TransactionItem {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  tx_date: string;
}

function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayDiffFromToday(targetDate: string, todayStr: string): number {
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const [dy, dm, dd] = targetDate.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  return Math.round((dueUtc - todayUtc) / 86_400_000);
}

export default function UpcomingBillsBanner({
  userId,
  transactions,
  onSaved,
}: {
  userId: string;
  transactions: TransactionItem[];
  onSaved: () => Promise<void>;
}) {
  const { format: fmtMoney } = useCurrency();
  const [services, setServices] = useState<SubscriptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadDueServices = useCallback(async () => {
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from("subscriptions")
      .select("id, name, amount, billing_cycle, next_billing_date, category, is_active")
      .eq("user_id", userId)
      .eq("is_active", true)
      .not("next_billing_date", "is", null)
      .order("next_billing_date", { ascending: true });

    if (!fetchErr && data) {
      setServices(data as SubscriptionRow[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadDueServices();
  }, [loadDueServices, transactions]);

  const today = localDateString(new Date());

  const dueBills = useMemo(() => {
    return services
      .filter((s) => {
        if (!s.next_billing_date) return false;
        const diff = dayDiffFromToday(s.next_billing_date, today);
        return diff <= 7;
      })
      .map((s) => {
        const diff = dayDiffFromToday(s.next_billing_date!, today);
        return {
          ...s,
          diffDays: diff,
          isOverdue: diff < 0,
        };
      });
  }, [services, today]);

  const totalDueAmount = useMemo(
    () => dueBills.reduce((sum, item) => sum + Math.abs(Number(item.amount) || 0), 0),
    [dueBills]
  );

  const overdueCount = useMemo(
    () => dueBills.filter((item) => item.isOverdue).length,
    [dueBills]
  );

  async function handlePayNow(service: SubscriptionRow) {
    if (payingId || !service.next_billing_date) return;
    setError("");
    setSuccess("");
    setPayingId(service.id);

    try {
      const { data, error: rpcErr } = await supabase.rpc(
        "record_subscription_payment",
        {
          p_subscription_id: service.id,
          p_expected_due_date: service.next_billing_date,
          p_expected_amount: Number(service.amount),
          p_expected_cycle: service.billing_cycle,
          p_paid_on: today,
        }
      );

      if (rpcErr) throw rpcErr;
      if (typeof data !== "string") {
        throw new Error("Unable to verify payment result.");
      }

      setServices((prev) =>
        prev.map((item) =>
          item.id === service.id ? { ...item, next_billing_date: data } : item
        )
      );
      setSuccess(
        `Paid ${fmtMoney(Number(service.amount))} for ${service.name}. Next due date: ${data}.`
      );
      await onSaved();
    } catch (err) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Unable to record payment right now.";
      setError(msg);
    } finally {
      setPayingId(null);
    }
  }

  if (loading) return null;
  if (dueBills.length === 0 && !success && !error) return null;

  return (
    <section
      className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-3 ${
        overdueCount > 0
          ? "border-rose-500/35 bg-rose-500/5"
          : dueBills.length > 0
          ? "border-amber-500/35 bg-amber-500/5"
          : "border-emerald-500/30 bg-emerald-500/5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center border ${
              overdueCount > 0
                ? "bg-rose-500/10 border-rose-500/25 text-f360-red"
                : dueBills.length > 0
                ? "bg-amber-500/10 border-amber-500/25 text-amber-400"
                : "bg-emerald-500/10 border-emerald-500/25 text-f360-green"
            }`}
          >
            {overdueCount > 0 ? (
              <AlertCircle className="h-4 w-4" />
            ) : dueBills.length > 0 ? (
              <BellRing className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-f360-text">
              {dueBills.length > 0
                ? `Upcoming & Overdue Bills (${dueBills.length})`
                : "All Due Bills Paid"}
            </h2>
            <p className="text-xs text-f360-muted">
              {dueBills.length > 0
                ? `Total due within 7 days: ${fmtMoney(totalDueAmount)}`
                : "Your recurring bills are up to date for the next 7 days."}
            </p>
          </div>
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

      {dueBills.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {dueBills.map((bill) => {
            const badgeText =
              bill.diffDays < 0
                ? `Overdue by ${Math.abs(bill.diffDays)}d`
                : bill.diffDays === 0
                ? "Due today"
                : `Due in ${bill.diffDays}d`;

            return (
              <div
                key={bill.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-f360-border/80 bg-f360-panel px-3.5 py-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-f360-text truncate">
                      {bill.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        bill.isOverdue
                          ? "bg-rose-500/15 text-f360-red"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {badgeText}
                    </span>
                  </div>
                  <p className="text-xs text-f360-muted">
                    {fmtMoney(Number(bill.amount))} · {bill.billing_cycle} · Due{" "}
                    {bill.next_billing_date}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={payingId !== null}
                  onClick={() => handlePayNow(bill)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-f360-green px-3 py-2 text-xs font-semibold text-slate-950 hover:opacity-95 disabled:opacity-50 transition"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {payingId === bill.id ? "Paying..." : "Pay Now"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
