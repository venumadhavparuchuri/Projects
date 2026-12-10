import { FIXED_CATEGORIES, getCategory } from '../data/categories';
import type { Transaction } from '../data/types';
import { daysInMonth, monthKey } from './dates';

export interface MonthSummary {
  income: number;
  expenses: number;
  balance: number;
  count: number;
}

export interface CategoryTotal {
  id: string;
  label: string;
  color: string;
  total: number;
  share: number; // 0..1 of all expenses
}

export type BudgetState = 'none' | 'ok' | 'warning' | 'over';

export function inMonth(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((t) => monthKey(t.date) === month);
}

export function summarize(transactions: Transaction[]): MonthSummary {
  let income = 0;
  let expenses = 0;
  for (const t of transactions) {
    if (t.type === 'income') income += t.amount;
    else expenses += t.amount;
  }
  return { income, expenses, balance: income - expenses, count: transactions.length };
}

/** Expense totals per category, largest first. */
export function byCategory(transactions: Transaction[]): CategoryTotal[] {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) + t.amount);
  }
  const all = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals.entries()]
    .map(([id, total]) => {
      const c = getCategory(id);
      return { id, label: c.label, color: c.color, total, share: all ? total / all : 0 };
    })
    .sort((a, b) => b.total - a.total);
}

/** Spending per day of the month: index 0 is the 1st. */
export function dailySpending(transactions: Transaction[], month: string): number[] {
  const days = new Array(daysInMonth(month)).fill(0);
  for (const t of transactions) {
    if (t.type === 'expense' && monthKey(t.date) === month) {
      days[Number(t.date.slice(8, 10)) - 1] += t.amount;
    }
  }
  return days;
}

export function budgetStatus(spent: number, budget: number): { state: BudgetState; ratio: number; remaining: number } {
  if (budget <= 0) return { state: 'none', ratio: 0, remaining: 0 };
  const ratio = spent / budget;
  return {
    state: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok',
    ratio,
    remaining: budget - spent,
  };
}

/**
 * Projects month-end spending for the current month. Fixed costs (rent, bills) are counted
 * once; only day-to-day spending is extrapolated from the pace so far. Returns null before
 * the 3rd day of the month, when there's too little data for a useful estimate.
 */
export function projectedSpending(transactions: Transaction[], month: string, dayOfMonth: number): number | null {
  if (dayOfMonth < 3) return null;
  let fixed = 0;
  let variable = 0;
  for (const t of transactions) {
    if (t.type !== 'expense' || monthKey(t.date) !== month) continue;
    if (FIXED_CATEGORIES.has(t.category)) fixed += t.amount;
    else variable += t.amount;
  }
  return Math.round(fixed + (variable / dayOfMonth) * daysInMonth(month));
}

/**
 * A chart scale that keeps ordinary days readable when one day (e.g. rent) is far bigger:
 * about 2.5x the median non-zero day, but never below the reference line.
 */
export function chartCeiling(values: number[], reference = 0): number {
  const nonZero = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nonZero.length) return Math.max(reference, 1);
  const median = nonZero[Math.floor(nonZero.length / 2)];
  return Math.min(Math.max(nonZero[nonZero.length - 1], 1), Math.max(median * 2.5, reference * 1.25, 1));
}

export interface DayGroup {
  date: string;
  total: number; // net: income minus expenses
  data: Transaction[];
}

/** Groups transactions by date, newest first, for a sectioned list. */
export function groupByDay(transactions: Transaction[]): DayGroup[] {
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const groups: DayGroup[] = [];
  for (const t of sorted) {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) {
      g = { date: t.date, total: 0, data: [] };
      groups.push(g);
    }
    g.data.push(t);
    g.total += t.type === 'income' ? t.amount : -t.amount;
  }
  return groups;
}
