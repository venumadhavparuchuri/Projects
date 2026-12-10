import { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, SectionTitle } from '../../src/components/ui';
import { useStore } from '../../src/data/store';
import { confirm } from '../../src/lib/confirm';
import { toCsv } from '../../src/lib/csv';
import { today } from '../../src/lib/dates';
import { CURRENCIES, centsToInput, formatMoney, parseAmount } from '../../src/lib/money';
import { useTheme } from '../../src/theme';

export default function Settings() {
  const theme = useTheme();
  const { settings, transactions, updateSettings, loadSampleData, clearTransactions } = useStore();
  const [budget, setBudget] = useState(settings.monthlyBudget ? centsToInput(settings.monthlyBudget) : '');
  const [budgetError, setBudgetError] = useState('');
  const [message, setMessage] = useState('');

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage((m) => (m === text ? '' : m)), 3000);
  };

  const saveBudget = () => {
    if (!budget.trim()) {
      updateSettings({ monthlyBudget: 0 });
      setBudgetError('');
      return flash('Budget removed');
    }
    const cents = parseAmount(budget);
    if (cents === null) return setBudgetError('Enter an amount like 2000 or 1500.50');
    setBudgetError('');
    updateSettings({ monthlyBudget: cents });
    flash(`Budget set to ${formatMoney(cents, settings.currency)} per month`);
  };

  const exportCsv = async () => {
    const csv = toCsv(transactions);
    const filename = `spendwise-${today()}.csv`;
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      await Share.share({ title: filename, message: csv });
    }
  };

  const clear = async () => {
    if (await confirm('Delete all transactions?', `This removes all ${transactions.length} transactions from this device. It can't be undone.`, 'Delete')) {
      clearTransactions();
      flash('All transactions deleted');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionTitle>Currency</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {CURRENCIES.map((c) => {
            const active = settings.currency === c;
            return (
              <Pressable
                key={c}
                onPress={() => updateSettings({ currency: c })}
                accessibilityState={{ selected: active }}
                style={[styles.chip, { backgroundColor: active ? theme.primary : theme.subtle }]}
              >
                <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '700' }}>{c}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionTitle>Monthly budget</SectionTitle>
      <Card>
        <Text style={[styles.help, { color: theme.muted }]}>Overview shows how much of it you've used, and warns you at 80%.</Text>
        <View style={styles.inline}>
          <TextInput
            value={budget}
            onChangeText={setBudget}
            onSubmitEditing={saveBudget}
            keyboardType="decimal-pad"
            placeholder="No budget"
            placeholderTextColor={theme.muted}
            accessibilityLabel="Monthly budget"
            style={[styles.input, { color: theme.text, borderColor: budgetError ? theme.expense : theme.border, backgroundColor: theme.background }]}
          />
          <Button label="Save" onPress={saveBudget} />
        </View>
        {!!budgetError && <Text style={[styles.error, { color: theme.expense }]}>{budgetError}</Text>}
      </Card>

      <SectionTitle>Data</SectionTitle>
      <Card style={{ gap: 10 }}>
        <Text style={[styles.help, { color: theme.muted }]}>
          {transactions.length} transactions stored on this device. Nothing is sent to a server.
        </Text>
        <Button label="Export as CSV" variant="ghost" icon="download" onPress={exportCsv} />
        <Button
          label="Load sample data"
          variant="ghost"
          icon="sparkles"
          onPress={() => {
            loadSampleData();
            flash('Loaded three months of sample data');
          }}
        />
        <Button label="Delete all transactions" variant="danger" icon="trash" onPress={clear} />
      </Card>

      {!!message && (
        <View style={[styles.toast, { backgroundColor: theme.text }]}>
          <Text style={{ color: theme.background, fontWeight: '600' }}>{message}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  help: { fontSize: 14, lineHeight: 20 },
  inline: { flexDirection: 'row', gap: 10, marginTop: 12 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
  error: { marginTop: 8, fontSize: 13 },
  toast: { marginTop: 20, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
});
