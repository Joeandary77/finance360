"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { getAuthHeaders, getApiError } from "@/lib/api-auth";
import { Camera, CheckCircle2, AlertCircle, Loader2, Upload } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ReceiptScannerProps {
  userId: string;
  onSaved: () => Promise<void>;
}

export default function ReceiptScanner({ userId, onSaved }: ReceiptScannerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food & Dining");
  const [txDate, setTxDate] = useState("");
  const [confidence, setConfidence] = useState<string | null>(null);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setScanning(true);
    setStatusMsg(null);
    setIsError(false);

    try {
      const formData = new FormData();
      formData.append("user_id", userId);
      formData.append("file", file);

      const res = await fetch(`${API_URL}/receipts/scan`, {
        method: "POST",
        headers: await getAuthHeaders(userId),
        body: formData,
      });

      if (!res.ok) {
        throw new Error(
          await getApiError(res, "Receipt scan failed")
        );
      }

      const data = await res.json();
      setReceiptPath(data.receipt_path);
      setMerchant(data.merchant);
      setAmount(String(data.amount));
      setCategory(data.category);
      setTxDate(data.tx_date);
      setConfidence(data.confidence);
      setStatusMsg("Receipt uploaded & extracted! Review fields below and save.");
    } catch (err: unknown) {
      setIsError(true);
      setStatusMsg(err instanceof Error ? err.message : "Error scanning receipt.");
    } finally {
      setScanning(false);
    }
  }

  async function handleConfirmSave(e: React.FormEvent) {
    e.preventDefault();
    if (!merchant.trim() || !amount) return;
    setSaving(true);
    setStatusMsg(null);
    setIsError(false);

    const numeric = Math.abs(parseFloat(amount));
    const normalizedDate = /^\d{4}-\d{2}-\d{2}$/.test(txDate)
      ? txDate
      : new Date().toISOString().slice(0, 10);

    const payload: Record<string, unknown> = {
      user_id: userId,
      merchant: merchant.trim(),
      category,
      amount: -numeric,
      kind: "expense",
      tx_date: normalizedDate,
    };
    if (receiptPath) {
      payload.receipt_path = receiptPath;
    }

    const { error } = await supabase.from("transactions").insert(payload);

    if (error) {
      setIsError(true);
      setStatusMsg(`Supabase insert failed: ${error.message}`);
      setSaving(false);
      return;
    }

    setFile(null);
    setReceiptPath(null);
    setMerchant("");
    setAmount("");
    setConfidence(null);
    setStatusMsg("Expense logged to your Supabase transactions table!");
    await onSaved();
    setSaving(false);
  }

  return (
    <div className="rounded-2xl bg-[#121826] border border-slate-800/80 p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-emerald-400" />
          <div>
            <h2 className="text-base font-semibold text-white">AI Receipt Scanner</h2>
            <p className="text-xs text-slate-400">
              Snap a photo or upload a receipt to Supabase Storage & extract fields.
            </p>
          </div>
        </div>
        {confidence && (
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
            {confidence}
          </span>
        )}
      </div>

      <form onSubmit={handleScan} className="space-y-3">
        <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-[#0B0E14] hover:border-emerald-500/60 p-6 cursor-pointer transition text-center">
          <Upload className="h-6 w-6 text-emerald-400 mb-2" />
          <span className="text-sm font-medium text-slate-200">
            {file ? file.name : "Tap to take photo or choose receipt image"}
          </span>
          <span className="text-xs text-slate-500 mt-1">
            Tip: Naming a test file like &ldquo;Starbucks_14.75.jpg&rdquo; tests fallback parsing too
          </span>
          <input
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <button
          type="submit"
          disabled={!file || scanning}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          <span>{scanning ? "Uploading & Extracting..." : "Upload & Scan Receipt"}</span>
        </button>
      </form>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs border ${
            isError
              ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
              : "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
          }`}
        >
          {isError ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{statusMsg}</span>
        </div>
      )}

      {receiptPath && (
        <form onSubmit={handleConfirmSave} className="space-y-3 pt-3 border-t border-slate-800">
          <p className="text-xs font-semibold text-slate-300">Confirm Extracted Expense</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="Merchant"
              className="rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2 text-sm text-white"
            />
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              className="rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2 text-sm text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2 text-sm text-white"
            >
              <option>Food & Dining</option>
              <option>Groceries</option>
              <option>Transport</option>
              <option>Subscriptions</option>
              <option>Shopping</option>
              <option>General</option>
            </select>
            <input
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="rounded-xl bg-[#0B0E14] border border-slate-700/80 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-sm font-semibold text-slate-950 transition"
          >
            {saving ? "Saving..." : "Confirm & Log Expense"}
          </button>
        </form>
      )}
    </div>
  );
}
