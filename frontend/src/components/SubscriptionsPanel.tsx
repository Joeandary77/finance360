"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  Repeat,
  Plus,
  Pencil,
  Trash2,
  PauseCircle,
  PlayCircle,
  CalendarDays,
  Loader2,
  X,
  ArrowDownToLine,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useCurrency } from "@/components/CurrencyProvider";

type BillingCycle = "weekly" | "monthly" | "yearly";

interface Subscription {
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

interface Props {
  userId: string;
  transactions: TransactionItem[];
  onSaved: () => Promise<void>;
}

const EMPTY_FORM = {
  name: "",
  amount: "",
  cycle: "monthly" as BillingCycle,
  date: "",
  category: "Subscriptions",
};

const FIELDS =
  "id,name,amount,billing_cycle,next_billing_date,category,is_active";

const inputStyle =
  "w-full min-w-0 min-h-12 rounded-xl border border-f360-input-border bg-f360-bg px-3 py-2 text-base text-f360-text focus:outline-none focus:border-emerald-500 disabled:opacity-50";

const iconButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-f360-surface disabled:opacity-40 transition";

const primaryButton =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 transition";

const secondaryButton =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl border border-f360-border px-4 text-sm font-medium text-f360-secondary disabled:opacity-50";

function money(value: number) {
  return Number(value).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

function monthlyCost(service: Subscription) {
  const amount = Number(service.amount);

  switch (service.billing_cycle) {
    case "weekly":
      return amount * 52 / 12;
    case "yearly":
      return amount / 12;
    default:
      return amount;
  }
}

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

export default function SubscriptionsPanel(props: Props) {
  const { format: fmtMoney } = useCurrency();
  return (
    <SubscriptionManager
      key={props.userId}
      userId={props.userId}
      transactions={props.transactions}
      onSaved={props.onSaved}
    />
  );
}

function SubscriptionManager({
  userId,
  transactions,
  onSaved,
}: Props) {
  const [services, setServices] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletePayments, setDeletePayments] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showLegacy, setShowLegacy] = useState(false);

  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [paymentDate, setPaymentDate] = useState("");


  useEffect(() => {
    let cancelled = false;

    async function loadServices() {
      setLoading(true);
      setError("");

      try {
        const { data, error } = await supabase
          .from("subscriptions")
          .select(FIELDS)
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (error) throw error;

        if (!cancelled) {
          setServices((data || []) as Subscription[]);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setLoaded(false);
          setError("Unable to load your subscriptions.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadServices();

    return () => {
      cancelled = true;
    };
  }, [userId, reload]);

  const activeServices = services.filter(
    (service) => service.is_active
  );

  const monthlyTotal = activeServices.reduce(
    (sum, service) => sum + monthlyCost(service),
    0
  );

  const yearlyTotal = monthlyTotal * 12;

  const today = localDate(new Date());

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  const upcomingDate = localDate(nextWeek);

  const currentMonth = today.slice(0, 7);

  const actualMonthlyPayments = transactions
    .filter(
      (tx) =>
        tx.kind === "expense" &&
        tx.category.trim().toLowerCase() === "subscriptions" &&
        tx.tx_date.startsWith(currentMonth)
    )
    .reduce(
      (sum, tx) => sum + Math.abs(Number(tx.amount)),
      0
    );

  const rankedServices = [...activeServices].sort(
    (a, b) => monthlyCost(b) - monthlyCost(a)
  );

  const highestMonthlyCost = Math.max(
    1,
    ...rankedServices.map(monthlyCost)
  );


  const upcoming = activeServices.filter(
    (service) =>
      service.next_billing_date &&
      service.next_billing_date >= today &&
      service.next_billing_date <= upcomingDate
  ).length;

  const legacyServices = useMemo(() => {
    const trackedNames = new Set(
      services.map((service) =>
        normalizeName(service.name)
      )
    );

    const candidates = new Map<string, TransactionItem>();

    const ordered = [...transactions].sort(
      (a, b) => b.tx_date.localeCompare(a.tx_date)
    );

    for (const tx of ordered) {
      if (
        tx.kind !== "expense" ||
        tx.category.toLowerCase() !== "subscriptions"
      ) {
        continue;
      }

      const name = normalizeName(tx.merchant);

      if (
        name &&
        !trackedNames.has(name) &&
        !candidates.has(name)
      ) {
        candidates.set(name, tx);
      }
    }

    return Array.from(candidates.values());
  }, [transactions, services]);

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  function openCreate() {
    clearMessages();
    setEditingId(null);
    setDeletingId(null);
    setForm({ ...EMPTY_FORM });
    setFormOpen(true);
  }

  function openEdit(service: Subscription) {
    clearMessages();
    setEditingId(service.id);
    setDeletingId(null);

    setForm({
      name: service.name,
      amount: String(service.amount),
      cycle: service.billing_cycle,
      date: service.next_billing_date || "",
      category: service.category,
    });

    setFormOpen(true);
  }

  function importLegacy(tx: TransactionItem) {
    openCreate();

    setForm({
      name: tx.merchant,
      amount: String(Math.abs(Number(tx.amount))),
      cycle: "monthly",
      date: "",
      category: "Subscriptions",
    });

    setShowLegacy(false);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setError("");
  }

  async function saveService(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busy || !loaded) return;

    clearMessages();

    const amount = Number(form.amount);

    if (
      !form.name.trim() ||
      !form.category.trim() ||
      !form.amount.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 9999999999.99
    ) {
      setError("Please enter valid service details.");
      return;
    }

    const duplicate = services.some(
      (service) =>
        service.id !== editingId &&
        normalizeName(service.name) ===
          normalizeName(form.name)
    );

    if (duplicate) {
      setError("A service with this name already exists.");
      return;
    }

    setBusy(true);

    const payload = {
      name: form.name.trim(),
      amount,
      billing_cycle: form.cycle,
      next_billing_date: form.date || null,
      category: form.category.trim(),
    };

    try {
      const query = editingId
        ? supabase
            .from("subscriptions")
            .update(payload)
            .eq("id", editingId)
            .eq("user_id", userId)
        : supabase
            .from("subscriptions")
            .insert({
              ...payload,
              user_id: userId,
              is_active: true,
            });

      const { data, error } = await query
        .select(FIELDS)
        .single();

      if (error || !data) throw error || new Error();

      const saved = data as Subscription;

      setServices((previous) =>
        editingId
          ? previous.map((service) =>
              service.id === saved.id ? saved : service
            )
          : [saved, ...previous]
      );

      setSuccess(
        editingId
          ? "Service updated successfully."
          : "Subscription added successfully."
      );

      closeForm();
    } catch {
      setError("Unable to save the service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleService(service: Subscription) {
    if (busy || !loaded) return;

    clearMessages();
    setBusy(true);

    try {
      const { data, error } = await supabase
        .from("subscriptions")
        .update({
          is_active: !service.is_active,
        })
        .eq("id", service.id)
        .eq("user_id", userId)
        .select(FIELDS)
        .single();

      if (error || !data) throw error || new Error();

      setServices((previous) =>
        previous.map((item) =>
          item.id === service.id
            ? data as Subscription
            : item
        )
      );

      setSuccess(
        service.is_active
          ? "Subscription tracking paused."
          : "Subscription tracking resumed."
      );
    } catch {
      setError("Unable to update the service status.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(service: Subscription) {
    if (
      busy ||
      !loaded ||
      !service.is_active ||
      !service.next_billing_date ||
      paymentId !== service.id
    ) return;

    clearMessages();

    if (!paymentDate || paymentDate > today) {
      setError("Please select a valid payment date.");
      return;
    }

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        "record_subscription_payment",
        {
          p_subscription_id: service.id,
          p_expected_due_date: service.next_billing_date,
          p_expected_amount: Number(service.amount),
          p_expected_cycle: service.billing_cycle,
          p_paid_on: paymentDate,
        }
      );

      if (error) throw error;

      if (typeof data !== "string") {
        throw new Error("Unable to verify payment result.");
      }

      setServices((previous) =>
        previous.map((item) =>
          item.id === service.id
            ? { ...item, next_billing_date: data }
            : item
        )
      );

      setPaymentId(null);

      setSuccess(
        "Payment recorded. Your next billing date has been updated."
      );

      try {
        await onSaved();
      } catch {
        setError(
          "Payment saved, but the dashboard could not refresh. Reload the page."
        );
      }

    } catch (err) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "";

      setError(
        message ||
        "Unable to verify the payment. Refresh before trying again."
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteService(id: string) {
    if (busy || !loaded || deletingId !== id) return;

    const targetService = services.find((s) => s.id === id);
    clearMessages();
    setBusy(true);

    try {
      const { data, error } = await supabase
        .from("subscriptions")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id")
        .single();

      if (error || !data) throw error || new Error();

      if (deletePayments && targetService) {
        const targetMerchant = normalizeName(targetService.name);
        const matchingTxIds = transactions
          .filter(
            (tx) =>
              tx.kind === "expense" &&
              tx.category.trim().toLowerCase() === "subscriptions" &&
              normalizeName(tx.merchant) === targetMerchant
          )
          .map((tx) => tx.id);

        if (matchingTxIds.length > 0) {
          const { error: txErr } = await supabase
            .from("transactions")
            .delete()
            .in("id", matchingTxIds)
            .eq("user_id", userId);
          if (txErr) throw txErr;
        }
      }

      setServices((previous) =>
        previous.filter((service) => service.id !== id)
      );

      setDeletingId(null);
      setDeletePayments(false);
      setSuccess(
        deletePayments
          ? "Subscription and recorded payments removed."
          : "Subscription removed successfully."
      );
      await onSaved();
    } catch {
      setError("Unable to remove the subscription.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-f360-border bg-f360-panel p-4 sm:p-5 space-y-4">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-f360-green">
            <Repeat className="h-5 w-5" />
          </div>

          <div>
            <h2 className="font-semibold text-f360-text">
              Recurring Services
            </h2>
            <p className="text-xs text-f360-muted">
              Manage your subscriptions
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={busy || loading || !loaded || paymentId !== null}
          onClick={openCreate}
          className={primaryButton}
        >
          <Plus className="h-4 w-4" />
          Add service
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-f360-red"
        >
          {error}

          {!loaded && (
            <button
              type="button"
              disabled={loading}
              onClick={() => setReload((value) => value + 1)}
              className="ml-3 font-semibold underline"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {success && (
        <p
          role="status"
          className="rounded-xl bg-emerald-500/10 p-3 text-sm text-f360-green"
        >
          {success}
        </p>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-f360-muted">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading subscriptions...
        </div>
      )}

      {loaded && !loading && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              ["Monthly estimate", money(monthlyTotal)],
              ["Annual estimate", money(yearlyTotal)],
              ["Active services", String(activeServices.length)],
              ["Due within 7 days", String(upcoming)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="min-w-0 rounded-xl border border-f360-border bg-f360-bg p-3"
              >
                <p className="text-xs text-f360-muted">
                  {label}
                </p>

                <p className="mt-2 break-words text-lg font-bold text-f360-text">
                  {value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-f360-border bg-f360-bg p-4 space-y-4">

            <div>
              <h3 className="text-sm font-semibold text-f360-text">
                Monthly recurring costs
              </h3>

              <p className="mt-1 text-xs text-f360-muted">
                Estimated costs from active subscriptions
              </p>
            </div>

            <div className="space-y-3">
              {rankedServices.map((service) => (
                <div key={service.id} className="space-y-1.5">

                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words text-sm text-f360-secondary">
                      {service.name}
                    </span>

                    <span className="shrink-0 text-sm font-medium text-f360-text">
                      {money(monthlyCost(service))}
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-f360-surface">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{
                        width: `${monthlyCost(service) / highestMonthlyCost * 100}%`,
                      }}
                    />
                  </div>

                </div>
              ))}
            </div>

            {rankedServices.length === 0 && (
              <p className="text-sm text-f360-muted">
                No active recurring services.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-f360-border pt-3">

              <div className="min-w-0">
                <p className="text-xs text-f360-muted">
                  Expected monthly cost
                </p>
                <p className="mt-1 break-words text-lg font-bold text-f360-green">
                  {money(monthlyTotal)}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-f360-muted">
                  Actually paid this month
                </p>
                <p className="mt-1 break-words text-lg font-bold text-f360-text">
                  {money(actualMonthlyPayments)}
                </p>
              </div>

            </div>

            <p className="text-xs text-f360-muted">
              Expected costs are estimates.
              Actual payments come from your transaction history.
            </p>

          </div>

          {formOpen && (
            <form
              onSubmit={saveService}
              className="rounded-xl border border-f360-border bg-f360-bg p-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-f360-text">
                  {editingId ? "Edit service" : "Add a service"}
                </h3>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={busy}
                  aria-label="Close service form"
                  className={iconButton}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-sm text-f360-secondary">
                  Service name
                </span>
                <input
                  required
                  maxLength={100}
                  disabled={busy}
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="e.g. Netflix"
                  className={inputStyle}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-sm text-f360-secondary">
                    Billing amount ($)
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    required
                    min="0.01"
                    max="9999999999.99"
                    step="0.01"
                    disabled={busy}
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                    placeholder="15.99"
                    className={inputStyle}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-sm text-f360-secondary">
                    Billing frequency
                  </span>
                  <select
                    disabled={busy}
                    value={form.cycle}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        cycle: e.target.value as BillingCycle,
                      })
                    }
                    className={inputStyle}
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-sm text-f360-secondary">
                  Category
                </span>
                <input
                  required
                  maxLength={100}
                  disabled={busy}
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="Entertainment, Music, Technology..."
                  className={inputStyle}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-sm text-f360-secondary">
                  Next billing date (optional)
                </span>
                <input
                  type="date"
                  disabled={busy}
                  value={form.date}
                  onChange={(e) =>
                    setForm({ ...form, date: e.target.value })
                  }
                  className={inputStyle}
                />
              </label>

              <p className="text-xs text-f360-muted">
                This tracks a recurring service.
                It does not charge you or register a payment.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={closeForm}
                  className={secondaryButton}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className={primaryButton}
                >
                  {busy && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}

                  {editingId ? "Save changes" : "Add service"}
                </button>
              </div>
            </form>
          )}

          {legacyServices.length > 0 && (
            <div className="rounded-xl border border-f360-border bg-f360-bg p-3 space-y-3">
              <button
                type="button"
                disabled={busy}
                aria-expanded={showLegacy}
                onClick={() => setShowLegacy(!showLegacy)}
                className="flex w-full items-center gap-2 text-left text-sm font-medium text-f360-green"
              >
                <ArrowDownToLine className="h-4 w-4 shrink-0" />
                Import from past subscription payments
                ({legacyServices.length})
              </button>

              {showLegacy && (
                <>
                  <p className="text-xs text-f360-muted">
                    Review the amount, frequency and billing date
                    before saving. Past payments will remain unchanged.
                  </p>

                  {legacyServices.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-f360-border p-3"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-f360-text">
                          {tx.merchant}
                        </p>

                        <p className="text-xs text-f360-muted">
                          Last recorded: {money(Math.abs(Number(tx.amount)))}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={busy || formOpen || paymentId !== null}
                        onClick={() => importLegacy(tx)}
                        className={secondaryButton}
                      >
                        Import
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {services.length === 0 && !formOpen && (
            <div className="rounded-xl border border-dashed border-f360-border p-7 text-center">
              <Repeat className="mx-auto h-9 w-9 text-f360-muted" />

              <p className="mt-3 font-semibold text-f360-text">
                No recurring services yet
              </p>

              <p className="mt-1 text-sm text-f360-muted">
                Add a service or import one from your past payments.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {services.map((service) => {
              const overdue =
                service.is_active &&
                service.next_billing_date &&
                service.next_billing_date < today;

              const dueSoon =
                service.is_active &&
                service.next_billing_date &&
                service.next_billing_date >= today &&
                service.next_billing_date <= upcomingDate;

              return (
                <article
                  key={service.id}
                  className="min-w-0 rounded-xl border border-f360-border bg-f360-bg p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-lg font-bold text-f360-green">
                      {service.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-semibold text-f360-text">
                        {service.name}
                      </h3>

                      <p className="break-words text-xs text-f360-muted">
                        {service.category}
                      </p>

                      <p className="mt-2 flex items-center gap-1 text-xs text-f360-muted">
                        <CalendarDays className="h-3.5 w-3.5 shrink-0" />

                        {service.next_billing_date
                          ? new Date(
                              `${service.next_billing_date}T00:00:00`
                            ).toLocaleDateString()
                          : "No billing date"}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-bold text-f360-text">
                        {money(service.amount)}
                      </p>

                      <p className="text-xs capitalize text-f360-muted">
                        {service.billing_cycle}
                      </p>
                    </div>
                  </div>

                  {overdue && (
                    <p className="text-xs font-medium text-f360-red">
                      Billing date passed - update payment date
                    </p>
                  )}

                  {dueSoon && (
                    <p className="text-xs font-medium text-amber-600">
                      Upcoming payment
                    </p>
                  )}

                  {service.is_active && (
                    paymentId === service.id ? (
                      <div className="rounded-xl border border-f360-border bg-f360-panel p-3 space-y-3">

                        <p className="text-sm font-semibold text-f360-text">
                          Record payment
                        </p>

                        <p className="text-sm text-f360-secondary">
                          Record {money(service.amount)} as a paid expense.
                        </p>

                        <label className="block space-y-1">
                          <span className="text-xs text-f360-muted">
                            Payment date
                          </span>

                          <input
                            type="date"
                            value={paymentDate}
                            max={today}
                            disabled={busy}
                            onChange={(e) =>
                              setPaymentDate(e.target.value)
                            }
                            className={inputStyle}
                          />
                        </label>

                        <p className="text-xs text-f360-muted">
                          This records a payment you already made.
                          It does not charge your account.
                        </p>

                        {error && (
                          <p role="alert" className="text-xs text-f360-red">
                            {error}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setPaymentId(null);
                              clearMessages();
                            }}
                            className={secondaryButton}
                          >
                            Cancel
                          </button>

                          <button
                            type="button"
                            disabled={busy || !paymentDate || paymentDate > today}
                            onClick={() => void recordPayment(service)}
                            className={primaryButton}
                          >
                            {busy ? "Recording..." : "Confirm"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <button
                          type="button"
                          disabled={
                            busy ||
                            formOpen ||
                            paymentId !== null ||
                            deletingId !== null ||
                            !service.next_billing_date
                          }
                          onClick={() => {
                            clearMessages();
                            setPaymentId(service.id);
                            setPaymentDate(today);
                          }}
                          className="min-h-11 w-full rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-sm font-semibold text-f360-green disabled:opacity-40"
                        >
                          Record payment
                        </button>

                        {!service.next_billing_date && (
                          <p className="text-xs text-f360-muted">
                            Set a billing date to enable payments.
                          </p>
                        )}
                      </div>
                    )
                  )}

                  {deletingId === service.id ? (
                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 space-y-3">
                      <p className="text-sm text-f360-red">
                        Remove this service from tracking?
                      </p>

                      <label className="flex items-start gap-2 text-xs text-f360-secondary cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={deletePayments}
                          disabled={busy}
                          onChange={(e) => setDeletePayments(e.target.checked)}
                          className="mt-0.5 rounded border-f360-border"
                        />
                        <span>
                          Also delete recorded payments for{" "}
                          <strong className="text-f360-text">{service.name}</strong>{" "}
                          from transaction history
                        </span>
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeletingId(null);
                            setDeletePayments(false);
                          }}
                          className={secondaryButton}
                        >
                          Cancel
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => deleteService(service.id)}
                          className="min-h-11 rounded-xl bg-rose-700 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {busy ? "Removing..." : "Remove"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 border-t border-f360-border pt-2">
                      <span className={`text-xs font-medium ${
                        service.is_active
                          ? "text-f360-green"
                          : "text-f360-muted"
                      }`}>
                        {service.is_active ? "Active" : "Paused"}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || formOpen || paymentId !== null}
                          onClick={() => openEdit(service)}
                          aria-label={`Edit ${service.name}`}
                          title="Edit service"
                          className={`${iconButton} text-f360-muted`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          disabled={busy || formOpen || paymentId !== null}
                          onClick={() => toggleService(service)}
                          aria-label={`${service.is_active ? "Pause" : "Resume"} ${service.name}`}
                          title={service.is_active ? "Pause tracking" : "Resume tracking"}
                          className={`${iconButton} text-f360-muted`}
                        >
                          {service.is_active ? (
                            <PauseCircle className="h-5 w-5" />
                          ) : (
                            <PlayCircle className="h-5 w-5" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busy || formOpen || paymentId !== null}
                          onClick={() => {
                            clearMessages();
                            setDeletePayments(false);
                            setDeletingId(service.id);
                          }}
                          aria-label={`Remove ${service.name}`}
                          title="Remove service"
                          className={`${iconButton} text-f360-red`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <p className="text-xs text-f360-muted">
            Estimates include active services only.
            Weekly costs use 52 billing periods per year.
            Pausing or removing tracking does not cancel
            your subscription with the provider.
          </p>
        </>
      )}
    </section>
  );
}
