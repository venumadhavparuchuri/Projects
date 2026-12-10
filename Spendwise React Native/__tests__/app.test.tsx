import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { reducer, State } from '../src/data/store';
import { DEFAULT_SETTINGS } from '../src/data/types';

// Render the real screens from the app/ directory.
const routes = {
  _layout: require('../app/_layout').default,
  '(tabs)/_layout': require('../app/(tabs)/_layout').default,
  '(tabs)/index': require('../app/(tabs)/index').default,
  '(tabs)/transactions': require('../app/(tabs)/transactions').default,
  '(tabs)/settings': require('../app/(tabs)/settings').default,
  transaction: require('../app/transaction').default,
};

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

describe('reducer', () => {
  const base: State = { version: 1, ready: true, transactions: [], settings: DEFAULT_SETTINGS };
  const t = { id: 'a', type: 'expense' as const, amount: 500, category: 'food', note: '', date: '2026-12-01', createdAt: 1 };

  it('adds, updates and removes transactions', () => {
    let s = reducer(base, { type: 'add', transaction: t });
    s = reducer(s, { type: 'update', id: 'a', changes: { amount: 900 } });
    expect(s.transactions[0].amount).toBe(900);
    s = reducer(s, { type: 'remove', id: 'a' });
    expect(s.transactions).toEqual([]);
  });

  it('replaces old sample data instead of duplicating it', () => {
    const sample = [{ ...t, id: 'sample-1' }];
    let s = reducer({ ...base, transactions: [t] }, { type: 'loadSample', transactions: sample });
    s = reducer(s, { type: 'loadSample', transactions: sample });
    expect(s.transactions.map((x) => x.id)).toEqual(['a', 'sample-1']);
  });
});

describe('app', () => {
  it('shows an empty state, then the dashboard after loading sample data', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByText('Load sample data'));
    expect(await screen.findByText('Balance this month')).toBeTruthy();
    expect(screen.getByText('Spending by category')).toBeTruthy();
  });

  it('adds an expense and saves it to device storage', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByLabelText('New transaction'));
    await fireEvent.press(await screen.findByText('Add transaction'));
    expect(await screen.findByText(/Enter an amount greater than zero/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Amount'), '18.75');
    await fireEvent.press(screen.getByLabelText('Groceries'));
    await fireEvent.changeText(screen.getByLabelText('Note'), 'Farmers market');
    await fireEvent.press(screen.getByText('Add transaction'));

    // The store saves after every change; let that write finish, then read what's on "disk".
    await act(async () => {});
    const saved = JSON.parse((await AsyncStorage.getItem('spendwise/data/v1')) ?? '{}');
    const added = saved.transactions?.find((t: { note: string }) => t.note === 'Farmers market');
    expect(added).toMatchObject({ amount: 1875, category: 'groceries', type: 'expense' });
  });
});
