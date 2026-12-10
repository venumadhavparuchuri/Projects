export const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'INR', 'AUD', 'JPY'] as const;

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, compact: boolean): Intl.NumberFormat {
  const key = `${currency}:${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: compact ? 0 : 2,
      minimumFractionDigits: compact ? 0 : undefined,
    });
    formatters.set(key, f);
  }
  return f;
}

/** Formats an amount in cents, e.g. 123456 -> "$1,234.56". */
export function formatMoney(cents: number, currency: string, { compact = false } = {}): string {
  return formatter(currency, compact).format(cents / 100);
}

/**
 * Parses user input such as "12", "12.5", "1,234.50" or "$9.99" into cents.
 * Returns null for anything that isn't a positive amount with at most two decimals.
 */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[\s,$€£₹¥]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isFinite(cents) || cents <= 0 || cents > 100_000_000_00) return null;
  return cents;
}

/** Cents -> plain editable string, e.g. 1250 -> "12.50", 1200 -> "12". */
export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
