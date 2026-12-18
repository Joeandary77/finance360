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

function isSupportedReceiptFile(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  if (file.type === "application/pdf") return true;
  return file.name.toLowerCase().endsWith(".pdf");
}

export default function ReceiptScanner({ userId, onSaved }: ReceiptScannerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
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

  function assignReceiptFile(selected: File | undefined) {
    if (!selected) return;

    setFile(null);
    setReceiptPath(null);
    setConfidence(null);
    setMerchant("");
    setAmount("");
    setStatusMsg(null);
    setIsError(false);

    if (selected.size === 0) {
      setIsError(true);
      setStatusMsg("This file is empty. Please choose another receipt.");
      return;
    }

    if (!isSupportedReceiptFile(selected)) {
      setIsError(true);
      setStatusMsg("Please upload an image or PDF receipt.");
      return;
    }

    setFile(selected);
  }

  function handleFileSelection(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const selected = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    assignReceiptFile(selected);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (scanning || saving) return;
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (scanning || saving) return;
    let dropped: File | undefined = e.dataTransfer.files?.[0];
    if (!dropped && e.dataTransfer.items?.length) {
      for (const item of Array.from(e.dataTransfer.items)) {
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (f) {
            dropped = f;
            break;
          }
        }
      }
    }
    if (!dropped) {
      setIsError(true);
      setStatusMsg(
        "Drag-and-drop isn't supported for Photos on iPhone Safari — tap Camera or Choose file instead."
      );
      return;
    }
    assignReceiptFile(dropped);
  }

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!file || scanning || saving) return;
    setReceiptPath(null);
    setConfidence(null);
    setScanning(true);
    setStatusMsg(null);
    setIsError(false);

    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      90000
    );

    try {
      const formData = new FormData();
      formData.append("user_id", userId);
      formData.append("file", file);

      const res = await fetch(`${API_URL}/receipts/scan`, {
        method: "POST",
        headers: await getAuthHeaders(userId),
        body: formData,
        signal: controller.signal,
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
      if (controller.signal.aborted) {
        setStatusMsg(
          "The scan took too long. Please try again."
        );
      } else if (err instanceof TypeError) {
        setStatusMsg(
          "Could not upload your receipt. Check your internet connection and try again."
        );
      } else {
        setStatusMsg(
          err instanceof Error
            ? err.message
            : "Unable to scan your receipt. Please try again."
        );
      }
    } finally {
      window.clearTimeout(timeout);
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
    <div className="rounded-2xl bg-f360-panel border border-f360-border/80 p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-f360-green" />
          <div>
            <h2 className="text-base font-semibold text-f360-text">AI Receipt Scanner</h2>
            <p className="text-xs text-f360-muted">
              <span className="hidden sm:inline">Drag &amp; drop a receipt, snap a photo, or upload an image/PDF to extract fields.</span><span className="sm:hidden">Snap a photo or choose an image/PDF from your gallery to extract fields.</span>
            </p>
          </div>
        </div>
        {confidence && (
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-violet-500/15 text-f360-purple border border-violet-500/30">
            {confidence}
          </span>
        )}
      </div>

      <form onSubmit={handleScan} className="space-y-3">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-3 transition ${
            isDragging
              ? "border-emerald-500 bg-emerald-500/10"
              : "border-f360-input-border/80 bg-f360-bg/40"
          }`}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0 min-h-28 flex flex-col items-center justify-center rounded-2xl border border-f360-input-border bg-f360-bg hover:border-emerald-500 p-3 cursor-pointer text-center focus-within:ring-2 focus-within:ring-emerald-500">
              <Camera className="h-7 w-7 text-f360-green mb-2" />

              <span className="text-sm font-semibold text-f360-text">
                Take photo
              </span>

              <span className="text-xs text-f360-muted mt-1">
                Use camera
              </span>

              <input
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Take a receipt photo"
                className="sr-only"
                disabled={scanning || saving}
                onChange={handleFileSelection}
              />
            </label>

            <label className="min-w-0 min-h-28 flex flex-col items-center justify-center rounded-2xl border border-f360-input-border bg-f360-bg hover:border-violet-500 p-3 cursor-pointer text-center focus-within:ring-2 focus-within:ring-violet-500">
              <Upload className="h-7 w-7 text-f360-purple mb-2" />

              <span className="text-sm font-semibold text-f360-text">
                Choose file
              </span>

              <span className="text-xs text-f360-muted mt-1">
                Gallery or files
              </span>

              <input
                type="file"
                accept="image/*,.pdf"
                aria-label="Choose a receipt file"
                className="sr-only"
                disabled={scanning || saving}
                onChange={handleFileSelection}
              />
            </label>
          </div>

          <p className="mt-2.5 text-center text-xs text-f360-muted">
            {isDragging
              ? "Drop your receipt image or PDF here..."
              : window.matchMedia("(pointer: coarse)").matches ? "Tip: On iPhone, use Camera or Choose file (drag-and-drop from Photos is limited in Safari)." : "Or drag and drop a receipt image or PDF anywhere in this box"}
          </p>
        </div>

        {file && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 min-w-0"
          >
            <CheckCircle2 className="h-5 w-5 text-f360-green shrink-0" />

            <div className="min-w-0 flex-1">
              <p className="text-sm text-f360-text break-all">
                {file.name}
              </p>

              <p className="text-xs text-f360-muted mt-1">
                {(file.size / 1024 / 1024).toFixed(2)} MB
                {" - Ready to scan"}
              </p>
            </div>

            <button
              type="button"
              disabled={scanning || saving}
              onClick={() => {
                setFile(null);
                setReceiptPath(null);
                setConfidence(null);
                setStatusMsg(null);
              }}
              className="min-h-11 px-2 text-xs text-f360-muted hover:text-f360-text"
            >
              Remove
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={!file || scanning || saving}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-f360-on-violet transition"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          <span>{scanning ? "Uploading & Extracting..." : "Upload & Scan Receipt"}</span>
        </button>
      </form>

      {scanning && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3"
        >
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-f360-purple" />
          <div>
            <p className="text-sm font-medium text-f360-text">
              Processing your receipt...
            </p>
            <p className="text-xs text-f360-muted mt-1">
              Uploading and extracting receipt details.
            </p>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs border ${
            isError
              ? "bg-rose-500/10 border-rose-500/30 text-f360-red"
              : "bg-emerald-500/10 border-emerald-500/30 text-f360-green"
          }`}
        >
          {isError ? (
            <AlertCircle className="h-4 w-4 text-f360-red shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-f360-green shrink-0" />
          )}
          <span role={isError ? "alert" : "status"}>{statusMsg}</span>
        </div>
      )}

      {receiptPath && (
        <form onSubmit={handleConfirmSave} className="space-y-3 pt-3 border-t border-f360-border">
          <p className="text-xs font-semibold text-f360-secondary">Confirm Extracted Expense</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="Merchant"
              className="rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text"
            />
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              className="rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text"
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
              className="rounded-xl bg-f360-bg border border-f360-input-border/80 px-3.5 py-2 text-sm text-f360-text"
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
