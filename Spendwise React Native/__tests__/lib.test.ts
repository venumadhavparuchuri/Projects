import { toCsv } from '../src/lib/csv';
import { addDays, addMonths, dayLabel, daysInMonth, monthLabel } from '../src/lib/dates';
import { centsToInput, formatMoney, parseAmount } from '../src/lib/money';
import { budgetStatus, byCategory, chartCeiling, dailySpending, groupByDay, projectedSpending, summarize } from '../src/lib/stats';
import { parseData } from '../src/data/storage';
import { sampleTransactions } from '../src/data/sample';
import type { Transaction } from '../src/data/types';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${n++}`,
  type: 'expense',
  amount: 1000,
  category: 'food',
  note: '',
  date: '2026-12-05',
  createdAt: n,
  ...over,
});

describe('money', () => {
  it('parses user input into cents', () => {
    expect(parseAmount('12')).toBe(1200);
    expect(parseAmount('12.5')).toBe(1250);
    expect(parseAmount('1,234.56')).toBe(123456);
    expect(parseAmount('$9.99')).toBe(999);
    expect(parseAmount('0.1')).toBe(10);
  });

  it('rejects invalid amounts', () => {
    for (const bad of ['', '0', '-5', 'abc', '1.234', '1.2.3', '.']) expect(parseAmount(bad)).toBeNull();
  });

  it('formats and round-trips amounts', () => {
    expect(formatMoney(123456, 'USD')).toBe('$1,234.56');
    expect(formatMoney(200000, 'USD', { compact: true })).toBe('$2,000');
    expect(centsToInput(1250)).toBe('12.50');
    expect(centsToInput(1200)).toBe('12');
  });
});

describe('dates', () => {
  it('handles month and day arithmetic across boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(daysInMonth('2024-02')).toBe(29);
    expect(monthLabel('2026-12')).toBe('December 2026');
  });

  it('labels days relative to today', () => {
    expect(dayLabel('2026-12-10', '2026-12-10')).toBe('Today');
    expect(dayLabel('2026-12-09', '2026-12-10')).toBe('Yesterday');
    expect(dayLabel('2026-12-07', '2026-12-10')).toBe('Mon, Dec 7');
    expect(dayLabel('2025-12-07', '2026-12-10')).toBe('Sun, Dec 7, 2025');
  });
});

describe('stats', () => {
  const data = [
    tx({ type: 'income', amount: 500000, category: 'salary', date: '2026-12-01' }),
    tx({ amount: 3000, category: 'food', date: '2026-12-01' }),
    tx({ amount: 7000, category: 'food', date: '2026-12-03' }),
    tx({ amount: 10000, category: 'transport', date: '2026-12-03' }),
  ];

  it('summarizes income, expenses and balance', () => {
    expect(summarize(data)).toEqual({ income: 500000, expenses: 20000, balance: 480000, count: 4 });
  });

  it('totals expenses by category, largest first', () => {
    const cats = byCategory(data);
    expect(cats.map((c) => [c.id, c.total])).toEqual([
      ['food', 10000],
      ['transport', 10000],
    ]);
    expect(cats[0].share).toBeCloseTo(0.5);
  });

  it('builds a per-day spending series for the month', () => {
    const days = dailySpending(data, '2026-12');
    expect(days).toHaveLength(31);
    expect(days[0]).toBe(3000);
    expect(days[2]).toBe(17000);
  });

  it('reports budget state', () => {
    expect(budgetStatus(5000, 0).state).toBe('none');
    expect(budgetStatus(5000, 10000)).toMatchObject({ state: 'ok', remaining: 5000 });
    expect(budgetStatus(8000, 10000).state).toBe('warning');
    expect(budgetStatus(12000, 10000)).toMatchObject({ state: 'over', remaining: -2000 });
  });

  it('projects month-end spending, counting fixed costs once', () => {
    const month = [
      tx({ amount: 150000, category: 'housing', date: '2026-11-01' }), // rent: not extrapolated
      tx({ amount: 6000, category: 'food', date: '2026-11-04' }),
      tx({ amount: 4000, category: 'food', date: '2026-11-09' }),
      tx({ type: 'income', amount: 500000, category: 'salary', date: '2026-11-01' }),
    ];
    // 10,000 of day-to-day spending over 10 days -> 30,000 for 30 days, plus 150,000 rent.
    expect(projectedSpending(month, '2026-11', 10)).toBe(180000);
    expect(projectedSpending(month, '2026-11', 2)).toBeNull();
  });

  it('keeps ordinary days readable when one day is huge', () => {
    const days = [145000, 2000, 3000, 2500, 0, 4000];
    expect(chartCeiling(days)).toBe(7500); // 2.5x the median non-zero day
    expect(chartCeiling([1000, 2000])).toBe(2000); // never above the largest value
    expect(chartCeiling([], 5000)).toBe(5000);
  });

  it('groups by day, newest first, with net totals', () => {
    const groups = groupByDay(data);
    expect(groups.map((g) => g.date)).toEqual(['2026-12-03', '2026-12-01']);
    expect(groups[0].total).toBe(-17000);
    expect(groups[1].total).toBe(497000);
  });
});

describe('csv', () => {
  it('exports signed amounts and escapes awkward values', () => {
    const csv = toCsv([
      tx({ amount: 1250, note: 'Lunch, with "team"', date: '2026-12-02' }),
      tx({ type: 'income', amount: 100000, category: 'salary', note: '=HYPERLINK()', date: '2026-12-01' }),
    ]);
    expect(csv.split('\n')).toEqual([
      'Date,Type,Category,Amount,Note',
      "2026-12-01,income,Salary,1000.00,'=HYPERLINK()",
      '2026-12-02,expense,Food,-12.50,"Lunch, with ""team"""',
      '',
    ]);
  });
});

describe('storage', () => {
  it('falls back to empty data for missing or corrupt storage', () => {
    expect(parseData(null).transactions).toEqual([]);
    expect(parseData('{not json').transactions).toEqual([]);
  });

  it('drops malformed transactions and fills in default settings', () => {
    const data = parseData(
      JSON.stringify({
        transactions: [tx({}), { id: 'bad', amount: -5 }, { ...tx({}), date: 'yesterday' }],
        settings: { currency: 'CAD' },
      }),
    );
    expect(data.transactions).toHaveLength(1);
    expect(data.settings).toEqual({ currency: 'CAD', monthlyBudget: 300000 });
  });
});

describe('sample data', () => {
  it('is deterministic and ends on the given day', () => {
    const a = sampleTransactions('2026-12-10');
    const b = sampleTransactions('2026-12-10');
    expect(a).toEqual(b);
    expect(a.every((t) => t.date <= '2026-12-10' && t.date >= '2026-10-01')).toBe(true);
    expect(a.some((t) => t.type === 'income')).toBe(true);
    expect(new Set(a.map((t) => t.id)).size).toBe(a.length);
  });
});
