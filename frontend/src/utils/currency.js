/**
 * Currency utils — detect symbol and locale from ticker or currency code.
 * Indian NSE (.NS) / BSE (.BO) stocks use INR (₹).
 */

/** Map currency code → display symbol */
const CURRENCY_SYMBOLS = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CNY: "¥",
  HKD: "HK$",
  SGD: "S$",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF",
  KRW: "₩",
};

/**
 * Determine currency from stockData (uses currency field from API,
 * falls back to ticker suffix detection).
 */
export function getCurrency(stockData) {
  // API already tells us the currency
  if (stockData?.currency) return stockData.currency;

  // Detect from ticker suffix
  const t = (stockData?.ticker || "").toUpperCase();
  if (t.endsWith(".NS") || t.endsWith(".BO")) return "INR";
  if (t.endsWith(".L"))  return "GBP";
  if (t.endsWith(".DE") || t.endsWith(".F")) return "EUR";
  if (t.endsWith(".HK")) return "HKD";
  if (t.endsWith(".T"))  return "JPY";
  if (t.endsWith(".SS") || t.endsWith(".SZ")) return "CNY";

  return "USD";
}

/** Get the display symbol for a currency code */
export function getSymbol(currency) {
  return CURRENCY_SYMBOLS[currency] || currency + " ";
}

/** Format price with correct currency symbol */
export function formatPrice(price, currency, decimals = 2) {
  if (price == null || isNaN(price)) return "—";
  const sym = getSymbol(currency);
  const val = Number(price).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sym}${val}`;
}

/** Format a price change with sign and symbol */
export function formatChange(change, changePct, currency) {
  const sym    = getSymbol(currency);
  const prefix = change >= 0 ? "+" : "";
  const chStr  = `${prefix}${sym}${Math.abs(change).toFixed(2)}`;
  const pctStr = `(${prefix}${changePct?.toFixed(2)}%)`;
  return `${chStr} ${pctStr}`;
}

/**
 * Is this an Indian exchange stock?
 * Used to colour-code / label the exchange badge.
 */
export function isIndianStock(stockData) {
  if (stockData?.currency === "INR") return true;
  if (stockData?.exchange === "NSE" || stockData?.exchange === "BSE") return true;
  const t = (stockData?.ticker || "").toUpperCase();
  return t.endsWith(".NS") || t.endsWith(".BO");
}

export default { getCurrency, getSymbol, formatPrice, formatChange, isIndianStock };
