import { useColorScheme } from 'react-native';

const light = {
  background: '#F4F5F9',
  card: '#FFFFFF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  subtle: '#EEF0F5',
  primary: '#4F46E5',
  primaryText: '#FFFFFF',
  income: '#16A34A',
  expense: '#DC2626',
  warning: '#D97706',
};

const dark: typeof light = {
  background: '#0B0F19',
  card: '#151B2B',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  border: '#242C40',
  subtle: '#1D2436',
  primary: '#818CF8',
  primaryText: '#0B0F19',
  income: '#4ADE80',
  expense: '#F87171',
  warning: '#FBBF24',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
