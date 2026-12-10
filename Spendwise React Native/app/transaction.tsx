import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../src/components/ui';
import { categoriesFor } from '../src/data/categories';
import { useStore } from '../src/data/store';
import type { TransactionType } from '../src/data/types';
import { confirm } from '../src/lib/confirm';
import { addDays, dayLabel, today } from '../src/lib/dates';
import { centsToInput, parseAmount } from '../src/lib/money';
import { useTheme } from '../src/theme';

/** Add a new transaction, or edit one when opened with ?id=... */
export default function TransactionScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { transactions, settings, addTransaction, updateTransaction, removeTransaction } = useStore();
  const existing = id ? transactions.find((t) => t.id === id) : undefined;

  const [type, setType] = useState<TransactionType>(existing?.type ?? 'expense');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '');
  const [category, setCategory] = useState(existing?.category ?? 'food');
  const [note, setNote] = useState(existing?.note ?? '');
  const [date, setDate] = useState(existing?.date ?? today());
  const [error, setError] = useState('');

  const options = categoriesFor(type);
  const switchType = (next: TransactionType) => {
    setType(next);
    if (!categoriesFor(next).some((c) => c.id === category)) setCategory(categoriesFor(next)[0].id);
  };

  const save = () => {
    const cents = parseAmount(amount);
    if (cents === null) {
      setError('Enter an amount greater than zero, e.g. 12.50');
      return;
    }
    const data = { type, amount: cents, category, note: note.trim(), date };
    if (existing) updateTransaction(existing.id, data);
    else addTransaction(data);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const remove = async () => {
    if (!existing) return;
    if (await confirm('Delete transaction?', 'This cannot be undone.', 'Delete')) {
      removeTransaction(existing.id);
      router.back();
    }
  };

  const accent = type === 'income' ? theme.income : theme.expense;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: existing ? 'Edit transaction' : 'New transaction' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Type */}
        <View style={[styles.segment, { backgroundColor: theme.subtle }]}>
          {(['expense', 'income'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => switchType(t)}
              accessibilityRole="button"
              accessibilityState={{ selected: type === t }}
              style={[styles.segmentItem, type === t && { backgroundColor: theme.card }]}
            >
              <Text style={{ fontWeight: '700', color: type === t ? (t === 'income' ? theme.income : theme.expense) : theme.muted }}>
                {t === 'expense' ? 'Expense' : 'Income'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Amount */}
        <View style={styles.amountRow}>
          <Text style={[styles.currency, { color: theme.muted }]}>{settings.currency}</Text>
          <TextInput
            value={amount}
            onChangeText={(v) => {
              setAmount(v);
              setError('');
            }}
            placeholder="0.00"
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            autoFocus={!existing}
            accessibilityLabel="Amount"
            style={[styles.amount, { color: accent }]}
          />
        </View>
        {!!error && <Text style={[styles.error, { color: theme.expense }]}>{error}</Text>}

        {/* Category */}
        <Text style={[styles.label, { color: theme.muted }]}>Category</Text>
        <View style={styles.grid}>
          {options.map((c) => {
            const active = c.id === category;
            return (
              <Pressable
                key={c.id}
                onPress={() => setCategory(c.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={c.label}
                style={[styles.cat, { backgroundColor: active ? c.color + '22' : theme.card, borderColor: active ? c.color : theme.border }]}
              >
                <Ionicons name={c.icon} size={22} color={c.color} />
                <Text style={[styles.catLabel, { color: theme.text }]} numberOfLines={1}>
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Date */}
        <Text style={[styles.label, { color: theme.muted }]}>Date</Text>
        <View style={[styles.dateRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Pressable onPress={() => setDate((d) => addDays(d, -1))} hitSlop={10} accessibilityLabel="Previous day">
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
          <Text style={[styles.dateText, { color: theme.text }]}>{dayLabel(date)}</Text>
          <Pressable
            onPress={() => setDate((d) => (d < today() ? addDays(d, 1) : d))}
            hitSlop={10}
            disabled={date >= today()}
            accessibilityLabel="Next day"
            style={{ opacity: date >= today() ? 0.3 : 1 }}
          >
            <Ionicons name="chevron-forward" size={22} color={theme.text} />
          </Pressable>
        </View>

        {/* Note */}
        <Text style={[styles.label, { color: theme.muted }]}>Note</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="What was it for? (optional)"
          placeholderTextColor={theme.muted}
          maxLength={80}
          accessibilityLabel="Note"
          style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.border }]}
        />

        <View style={{ marginTop: 24, gap: 10 }}>
          <Button label={existing ? 'Save changes' : 'Add transaction'} onPress={save} />
          {existing && <Button label="Delete" variant="danger" icon="trash" onPress={remove} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9 },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24 },
  currency: { fontSize: 18, fontWeight: '700' },
  amount: { fontSize: 44, fontWeight: '800', minWidth: 140, textAlign: 'center', paddingVertical: 4 },
  error: { textAlign: 'center', marginTop: 4, fontSize: 13 },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 24, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, borderWidth: 1.5 },
  catLabel: { fontSize: 12, fontWeight: '600' },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  dateText: { fontSize: 16, fontWeight: '600' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
});
