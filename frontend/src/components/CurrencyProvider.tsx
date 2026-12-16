"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import {
  buildUsdRatesFromBaseRates,
  convertAmount,
  formatMoney,
  normalizeCurrency,
  type SupportedCurrency,
} from "@/lib/currency";

interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => Promise<void>;
  savingCurrency: boolean;
  convert: (amount: number, fromCurrency?: string) => number;
  format: (
    amount: number,
    fromCurrency?: string,
    options?: { signed?: boolean; maximumFractionDigits?: number }
  ) => string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function CurrencyProvider({
  initialCurrency,
  children,
}: {
  initialCurrency?: string | null;
  children: ReactNode;
}) {
  const [currency, setCurrencyState] = useState<SupportedCurrency>(() =>
    normalizeCurrency(initialCurrency)
  );
  const [savingCurrency, setSavingCurrency] = useState(false);
  const [usdPerUnit, setUsdPerUnit] = useState<
    Partial<Record<SupportedCurrency, number>>
  >({});

  useEffect(() => {
    setCurrencyState(normalizeCurrency(initialCurrency));
  }, [initialCurrency]);

  useEffect(() => {
    let active = true;
    async function loadRates() {
      try {
        const res = await fetch(`${API_URL}/fx/rates?base=USD`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data?.rates) return;
        setUsdPerUnit(buildUsdRatesFromBaseRates("USD", data.rates));
      } catch {
        // Fallback rates in currency.ts handle offline or unreachable backend
      }
    }
    void loadRates();
    return () => {
      active = false;
    };
  }, []);

  const setCurrency = useCallback(
    async (next: SupportedCurrency) => {
      const normalized = normalizeCurrency(next);
      const prev = currency;
      // Update immediately so every KPI, chart, and ledger row converts on the spot
      setCurrencyState(normalized);
      setSavingCurrency(true);

      try {
        const { error } = await supabase.auth.updateUser({
          data: { preferred_currency: normalized },
        });
        if (error) throw error;
      } catch (err) {
        setCurrencyState(prev);
        throw err;
      } finally {
        setSavingCurrency(false);
      }
    },
    [currency]
  );

  const convert = useCallback(
    (amount: number, fromCurrency: string = "USD") =>
      convertAmount(amount, fromCurrency, currency, usdPerUnit),
    [currency, usdPerUnit]
  );

  const format = useCallback(
    (
      amount: number,
      fromCurrency: string = "USD",
      options?: { signed?: boolean; maximumFractionDigits?: number }
    ) => {
      const converted = convertAmount(amount, fromCurrency, currency, usdPerUnit);
      return formatMoney(converted, currency, options);
    },
    [currency, usdPerUnit]
  );

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      savingCurrency,
      convert,
      format,
    }),
    [currency, setCurrency, savingCurrency, convert, format]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    return {
      currency: "USD",
      setCurrency: async () => {},
      savingCurrency: false,
      convert: (amount) => amount,
      format: (amount, from = "USD", opts) => formatMoney(amount, from, opts),
    };
  }
  return ctx;
}
