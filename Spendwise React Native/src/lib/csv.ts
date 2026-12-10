import { getCategory } from '../data/categories';
import type { Transaction } from '../data/types';

function quote(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Free text from the user: also neutralise values a spreadsheet would run as a formula. */
function text(value: string): string {
  return quote(/^[=+\-@]/.test(value) ? `'${value}` : value);
}

export function toCsv(transactions: Transaction[]): string {
  const header = ['Date', 'Type', 'Category', 'Amount', 'Note'];
  const rows = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((t) => [
      t.date,
      t.type,
      text(getCategory(t.category).label),
      (t.type === 'expense' ? -t.amount / 100 : t.amount / 100).toFixed(2),
      text(t.note),
    ]);
  return [header, ...rows].map((r) => r.join(',')).join('\n') + '\n';
}
