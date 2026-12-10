import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyState, TransactionRow } from '../../src/components/ui';
import { CATEGORIES, getCategory } from '../../src/data/categories';
import { useStore } from '../../src/data/store';
import { dayLabel } from '../../src/lib/dates';
import { formatMoney } from '../../src/lib/money';
import { groupByDay } from '../../src/lib/stats';
import { useTheme } from '../../src/theme';

type Filter = 'all' | 'expense' | 'income' | string; // or a category id

export default function Transactions() {
  const theme = useTheme();
  const { transactions, settings } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const usedCategories = useMemo(() => {
    const ids = new Set(transactions.map((t) => t.category));
    return CATEGORIES.filter((c) => ids.has(c.id));
  }, [transactions]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = transactions.filter((t) => {
      if (filter === 'expense' || filter === 'income') {
        if (t.type !== filter) return false;
      } else if (filter !== 'all' && t.category !== filter) return false;
      if (!q) return true;
      return t.note.toLowerCase().includes(q) || getCategory(t.category).label.toLowerCase().includes(q);
    });
    return groupByDay(filtered);
  }, [transactions, query, filter]);

  const chips: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'expense', label: 'Expenses' },
    { id: 'income', label: 'Income' },
    ...usedCategories.map((c) => ({ id: c.id, label: c.label })),
  ];

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.searchWrap, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="search" size={18} color={theme.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search notes or categories"
          placeholderTextColor={theme.muted}
          style={[styles.search, { color: theme.text }]}
          accessibilityLabel="Search transactions"
          clearButtonMode="while-editing"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flexGrow: 0 }}>
        {chips.map((chip) => {
          const active = filter === chip.id;
          return (
            <Pressable
              key={chip.id}
              onPress={() => setFilter(chip.id)}
              accessibilityState={{ selected: active }}
              style={[styles.chip, { backgroundColor: active ? theme.primary : theme.card, borderColor: active ? theme.primary : theme.border }]}
            >
              <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600', fontSize: 13 }}>{chip.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.muted }]}>{dayLabel(section.date)}</Text>
            <Text style={[styles.sectionTotal, { color: section.total >= 0 ? theme.income : theme.muted }]}>
              {section.total >= 0 ? '+' : '−'}
              {formatMoney(Math.abs(section.total), settings.currency)}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={[styles.item, { backgroundColor: theme.card }]}>
            <TransactionRow t={item} currency={settings.currency} onPress={() => router.push({ pathname: '/transaction', params: { id: item.id } })} />
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={transactions.length ? 'search' : 'receipt'}
            title={transactions.length ? 'No matches' : 'No transactions yet'}
            body={transactions.length ? 'Try a different search or filter.' : 'Tap + to add your first expense or income.'}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  search: { flex: 1, paddingVertical: 10, fontSize: 15 },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 6, paddingHorizontal: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '700' },
  sectionTotal: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  item: { borderRadius: 14, marginBottom: 6, paddingHorizontal: 6 },
});
