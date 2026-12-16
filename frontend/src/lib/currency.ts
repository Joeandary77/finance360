export type SupportedCurrency = "USD" | "EUR" | "GBP" | "CAD" | "AED" | "LBP";

export interface CurrencyMeta {
  code: SupportedCurrency;
  label: string;
  symbol: string;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: "USD", label: "US Dollar (USD)", symbol: "$" },
  { code: "EUR", label: "Euro (EUR)", symbol: "€" },
  { code: "GBP", label: "British Pound (GBP)", symbol: "£" },
  { code: "CAD", label: "Canadian Dollar (CAD)", symbol: "CA$" },
  { code: "AED", label: "UAE Dirham (AED)", symbol: "AED " },
  { code: "LBP", label: "Lebanese Pound (LBP)", symbol: "L£ " },
];

// How many units of each currency equal 1 USD
const FALLBACK_UNITS_PER_USD: Record<SupportedCurrency, number> = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.38,
  AED: 3.6725,
  LBP: 89500.0,
};

export function normalizeCurrency(raw?: string | null): SupportedCurrency {
  const upper = (raw || "").trim().toUpperCase();
  const match = SUPPORTED_CURRENCIES.find((c) => c.code === upper);
  return match ? match.code : "USD";
}

export function buildUsdRatesFromBaseRates(
  baseCurrency: SupportedCurrency,
  ratesFromBase: Record<string, number>
): Record<SupportedCurrency, number> {
  // Returns "units of currency per 1 USD" for every supported currency
  const basePerUsd =
    baseCurrency === "USD"
      ? 1.0
      : ratesFromBase["USD"] && ratesFromBase["USD"] > 0
      ? ratesFromBase["USD"]
      : FALLBACK_UNITS_PER_USD[baseCurrency];

  const unitsPerUsd: Record<SupportedCurrency, number> = { ...FALLBACK_UNITS_PER_USD };
  unitsPerUsd["USD"] = 1.0;
  if (baseCurrency !== "USD" && basePerUsd > 0) {
    unitsPerUsd[baseCurrency] = basePerUsd;
  }

  for (const item of SUPPORTED_CURRENCIES) {
    const code = item.code;
    if (code === "USD" || code === baseCurrency) continue;
    const unitsPerBase = ratesFromBase[code];
    if (typeof unitsPerBase === "number" && unitsPerBase > 0) {
      unitsPerUsd[code] = basePerUsd * unitsPerBase;
    }
  }

  return unitsPerUsd;
}

export function convertAmount(
  amount: number,
  fromCurrency: string | undefined,
  toCurrency: string | undefined,
  unitsPerUsd?: Partial<Record<SupportedCurrency, number>>
): number {
  const from = normalizeCurrency(fromCurrency);
  const to = normalizeCurrency(toCurrency);
  if (from === to) return amount;

  const rates = { ...FALLBACK_UNITS_PER_USD, ...(unitsPerUsd || {}) };
  const fromPerUsd = rates[from] ?? FALLBACK_UNITS_PER_USD[from];
  const toPerUsd = rates[to] ?? FALLBACK_UNITS_PER_USD[to];
  if (!fromPerUsd || !toPerUsd) return amount;

  // Step 1: convert fromCurrency -> USD (divide by units per USD)
  const amountInUsd = amount / fromPerUsd;
  // Step 2: convert USD -> toCurrency (multiply by units per USD)
  return amountInUsd * toPerUsd;
}

export function formatMoney(
  amount: number,
  currency: string | undefined = "USD",
  options?: { signed?: boolean; maximumFractionDigits?: number }
): string {
  const code = normalizeCurrency(currency);
  const numeric = Number.isFinite(amount) ? amount : 0;
  const fractionDigits =
    options?.maximumFractionDigits ?? (code === "LBP" ? 0 : 2);

  let formatted: string;
  try {
    formatted = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(Math.abs(numeric));
  } catch {
    formatted = `${code} ${Math.abs(numeric).toFixed(fractionDigits)}`;
  }

  if (options?.signed && numeric !== 0) {
    return `${numeric < 0 ? "-" : "+"}${formatted}`;
  }
  return numeric < 0 ? `-${formatted}` : formatted;
}
