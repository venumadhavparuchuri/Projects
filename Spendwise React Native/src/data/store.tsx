import { createContext, ReactNode, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { sampleTransactions } from './sample';
import { EMPTY_DATA, loadData, saveData } from './storage';
import type { AppData, Settings, Transaction } from './types';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt'>;

export type Action =
  | { type: 'loaded'; data: AppData }
  | { type: 'add'; transaction: Transaction }
  | { type: 'update'; id: string; changes: Partial<NewTransaction> }
  | { type: 'remove'; id: string }
  | { type: 'settings'; changes: Partial<Settings> }
  | { type: 'loadSample'; transactions: Transaction[] }
  | { type: 'clear' };

export interface State extends AppData {
  ready: boolean;
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'loaded':
      return { ...action.data, ready: true };
    case 'add':
      return { ...state, transactions: [...state.transactions, action.transaction] };
    case 'update':
      return {
        ...state,
        transactions: state.transactions.map((t) => (t.id === action.id ? { ...t, ...action.changes } : t)),
      };
    case 'remove':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) };
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.changes } };
    case 'loadSample': {
      const real = state.transactions.filter((t) => !t.id.startsWith('sample-'));
      return { ...state, transactions: [...real, ...action.transactions] };
    }
    case 'clear':
      return { ...state, transactions: [] };
  }
}

let counter = 0;
export function newId(): string {
  return `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface Store extends State {
  addTransaction: (t: NewTransaction) => void;
  updateTransaction: (id: string, changes: Partial<NewTransaction>) => void;
  removeTransaction: (id: string) => void;
  updateSettings: (changes: Partial<Settings>) => void;
  loadSampleData: () => void;
  clearTransactions: () => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { ...EMPTY_DATA, ready: false });
  const loaded = useRef(false);

  useEffect(() => {
    loadData().then((data) => {
      loaded.current = true;
      dispatch({ type: 'loaded', data });
    });
  }, []);

  // Persist every change once the saved data has been loaded (never overwrite it with the empty initial state).
  useEffect(() => {
    if (!loaded.current || !state.ready) return;
    const { ready: _ready, ...data } = state;
    saveData(data).catch((err) => console.warn('Could not save data', err));
  }, [state]);

  const store = useMemo<Store>(
    () => ({
      ...state,
      addTransaction: (t) => dispatch({ type: 'add', transaction: { ...t, id: newId(), createdAt: Date.now() } }),
      updateTransaction: (id, changes) => dispatch({ type: 'update', id, changes }),
      removeTransaction: (id) => dispatch({ type: 'remove', id }),
      updateSettings: (changes) => dispatch({ type: 'settings', changes }),
      loadSampleData: () => dispatch({ type: 'loadSample', transactions: sampleTransactions() }),
      clearTransactions: () => dispatch({ type: 'clear' }),
    }),
    [state],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <StoreProvider>');
  return store;
}
