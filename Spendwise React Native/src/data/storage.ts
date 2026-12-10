import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppData, DEFAULT_SETTINGS, Transaction } from './types';

const KEY = 'spendwise/data/v1';

export const EMPTY_DATA: AppData = { version: 1, transactions: [], settings: DEFAULT_SETTINGS };

function isTransaction(t: unknown): t is Transaction {
  const x = t as Transaction;
  return (
    !!x &&
    typeof x.id === 'string' &&
    (x.type === 'expense' || x.type === 'income') &&
    Number.isInteger(x.amount) &&
    x.amount > 0 &&
    typeof x.category === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date)
  );
}

/** Reads saved data, dropping anything malformed instead of crashing the app. */
export function parseData(raw: string | null): AppData {
  if (!raw) return EMPTY_DATA;
  try {
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.filter(isTransaction).map((t: Transaction) => ({ ...t, note: typeof t.note === 'string' ? t.note : '', createdAt: t.createdAt ?? 0 }))
        : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return EMPTY_DATA;
  }
}

export async function loadData(): Promise<AppData> {
  return parseData(await AsyncStorage.getItem(KEY));
}

export async function saveData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}
