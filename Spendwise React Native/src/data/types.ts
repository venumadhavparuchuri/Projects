export type TransactionType = 'expense' | 'income';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Stored in cents to avoid floating-point rounding errors. */
  amount: number;
  category: string;
  note: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  createdAt: number;
}

export interface Settings {
  currency: string;
  /** Monthly spending budget in cents. 0 means no budget. */
  monthlyBudget: number;
}

export interface AppData {
  version: 1;
  transactions: Transaction[];
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = { currency: 'USD', monthlyBudget: 300000 };
