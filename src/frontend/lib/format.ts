// Money and terms. Formatting lives in the pages: the backend has no Intl.

const fmts: Record<string, Intl.NumberFormat> = {};
export function money(amount: number, currency?: string | null) {
  const c = (currency || 'USD').toUpperCase();
  try {
    // rupees group in lakhs and crores, whatever the system's language
    fmts[c] ||= new Intl.NumberFormat(c === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency: c });
    return fmts[c].format(amount);
  } catch {
    return c + ' ' + amount.toFixed(2);
  }
}
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'NZD', 'CAD', 'CHF', 'JPY', 'SEK', 'NOK', 'DKK', 'SGD', 'HKD', 'INR', 'ZAR', 'BRL', 'MXN'];
export const TERMS: [number, string][] = [[0, 'Due on receipt'], [7, 'Net 7'], [14, 'Net 14'], [15, 'Net 15'], [30, 'Net 30'], [45, 'Net 45'], [60, 'Net 60'], [90, 'Net 90']];
export function termsLabel(days: number) {
  const t = TERMS.find(([d]) => d === days);
  return t ? t[1] : `Net ${days} (custom)`;
}
