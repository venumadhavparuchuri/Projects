import { addMonths, daysInMonth, monthKey, today } from '../lib/dates';
import type { Transaction } from './types';

/** Deterministic pseudo-random numbers so the sample data looks the same every time. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

const RECURRING: [string, string, number, number][] = [
  // [category, note, amount in cents, day of month]
  ['housing', 'Rent', 145000, 1],
  ['bills', 'Phone plan', 4500, 5],
  ['bills', 'Electricity', 8900, 12],
  ['fun', 'Streaming subscriptions', 2600, 15],
];

const OCCASIONAL: [string, string, number, number][] = [
  // [category, note, min cents, max cents]
  ['food', 'Lunch', 1200, 2400],
  ['food', 'Coffee', 450, 750],
  ['food', 'Dinner out', 3500, 8500],
  ['groceries', 'Groceries', 4000, 13000],
  ['transport', 'Transit pass top-up', 2000, 5000],
  ['transport', 'Ride share', 1400, 3200],
  ['shopping', 'Clothes', 3000, 12000],
  ['shopping', 'Household items', 1500, 4500],
  ['fun', 'Movie night', 1800, 3600],
  ['health', 'Pharmacy', 1200, 4800],
];

/** About three months of realistic transactions ending today. */
export function sampleTransactions(end: string = today()): Transaction[] {
  const rand = rng(42);
  const out: Transaction[] = [];
  let n = 0;
  const add = (t: Omit<Transaction, 'id' | 'createdAt'>) =>
    out.push({ ...t, id: `sample-${n}`, createdAt: Date.parse(`${t.date}T12:00:00`) + n++ });

  const months = [addMonths(monthKey(end), -2), addMonths(monthKey(end), -1), monthKey(end)];
  for (const month of months) {
    const lastDay = month === monthKey(end) ? Number(end.slice(8, 10)) : daysInMonth(month);
    const date = (day: number) => `${month}-${String(day).padStart(2, '0')}`;

    for (const day of [1, 15]) {
      if (day <= lastDay) add({ type: 'income', amount: 260000, category: 'salary', note: 'Paycheque', date: date(day) });
    }
    if (lastDay >= 20) {
      add({ type: 'income', amount: 45000 + Math.round(rand() * 40000), category: 'freelance', note: 'Website project', date: date(20) });
    }
    for (const [category, note, amount, day] of RECURRING) {
      if (day <= lastDay) add({ type: 'expense', amount, category, note, date: date(day) });
    }
    for (let day = 1; day <= lastDay; day++) {
      const count = rand() < 0.25 ? 0 : rand() < 0.7 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const [category, note, min, max] = OCCASIONAL[Math.floor(rand() * OCCASIONAL.length)];
        const amount = Math.round((min + rand() * (max - min)) / 5) * 5;
        add({ type: 'expense', amount, category, note, date: date(day) });
      }
    }
  }
  // One trip in the previous month makes the category chart more interesting.
  add({ type: 'expense', amount: 38900, category: 'travel', note: 'Weekend train tickets', date: `${months[1]}-10` });
  return out;
}
