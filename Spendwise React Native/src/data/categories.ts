import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import type { TransactionType } from './types';

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface Category {
  id: string;
  label: string;
  icon: IconName;
  color: string;
  type: TransactionType;
}

export const CATEGORIES: Category[] = [
  { id: 'food', label: 'Food', icon: 'restaurant', color: '#F97316', type: 'expense' },
  { id: 'groceries', label: 'Groceries', icon: 'cart', color: '#22C55E', type: 'expense' },
  { id: 'transport', label: 'Transport', icon: 'bus', color: '#3B82F6', type: 'expense' },
  { id: 'housing', label: 'Housing', icon: 'home', color: '#8B5CF6', type: 'expense' },
  { id: 'bills', label: 'Bills', icon: 'flash', color: '#EAB308', type: 'expense' },
  { id: 'shopping', label: 'Shopping', icon: 'bag-handle', color: '#EC4899', type: 'expense' },
  { id: 'fun', label: 'Entertainment', icon: 'film', color: '#06B6D4', type: 'expense' },
  { id: 'health', label: 'Health', icon: 'medkit', color: '#EF4444', type: 'expense' },
  { id: 'travel', label: 'Travel', icon: 'airplane', color: '#14B8A6', type: 'expense' },
  { id: 'other', label: 'Other', icon: 'ellipsis-horizontal', color: '#64748B', type: 'expense' },
  { id: 'salary', label: 'Salary', icon: 'briefcase', color: '#16A34A', type: 'income' },
  { id: 'freelance', label: 'Freelance', icon: 'laptop', color: '#0EA5E9', type: 'income' },
  { id: 'gift', label: 'Gift', icon: 'gift', color: '#D946EF', type: 'income' },
  { id: 'other-income', label: 'Other income', icon: 'cash', color: '#65A30D', type: 'income' },
];

/** Fixed monthly costs: paid once a month, so they shouldn't be extrapolated like daily spending. */
export const FIXED_CATEGORIES = new Set(['housing', 'bills']);

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function getCategory(id: string): Category {
  return BY_ID.get(id) ?? BY_ID.get('other')!;
}

export function categoriesFor(type: TransactionType): Category[] {
  return CATEGORIES.filter((c) => c.type === type);
}
