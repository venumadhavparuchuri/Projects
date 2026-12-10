import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import BarChart from '../../src/components/BarChart';
import DonutChart from '../../src/components/DonutChart';
import { Button, Card, EmptyState, MonthSwitcher, ProgressBar, SectionTitle, TransactionRow } from '../../src/components/ui';
import { useStore } from '../../src/data/store';
import { addMonths, daysInMonth, monthKey, monthLabel, today } from '../../src/lib/dates';
import { formatMoney } from '../../src/lib/money';
import { budgetStatus, byCategory, chartCeiling, dailySpending, groupByDay, inMonth, projectedSpending, summarize } from '../../src/lib/stats';
import { useTheme } from '../../src/theme';

export default function Overview() {
  const theme = useTheme();
  const { transactions, settings, ready, loadSampleData } = useStore();
  const currentMonth = monthKey(today());
  const [month, setMonth] = useState(currentMonth);
  const { currency, monthlyBudget } = settings;

  const monthTx = useMemo(() => inMonth(transactions, month), [transactions, month]);
  const summary = useMemo(() => summarize(monthTx), [monthTx]);
  const categories = useMemo(() => byCategory(monthTx), [monthTx]);
  const daily = useMemo(() => dailySpending(monthTx, month), [monthTx, month]);
  const recent = useMemo(() => groupByDay(monthTx).flatMap((g) => g.data).slice(0, 5), [monthTx]);

  const budget = budgetStatus(summary.expenses, monthlyBudget);
  const isCurrent = month === currentMonth;
  const dayOfMonth = Number(today().slice(8, 10));
  const projection = isCurrent ? projectedSpending(monthTx, month, dayOfMonth) : null;
  const dailyBudget = monthlyBudget > 0 ? monthlyBudget / daysInMonth(month) : undefined;
  const budgetColor = budget.state === 'over' ? theme.expense : budget.state === 'warning' ? theme.warning : theme.income;
  const fmt = (c: number, compact = false) => formatMoney(c, currency, { compact });

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  if (transactions.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <EmptyState
          icon="wallet"
          title="Track where your money goes"
          body="Add your first expense or income, or load three months of sample data to explore the app."
          action={
            <View style={{ gap: 10, alignSelf: 'stretch' }}>
              <Button label="Add a transaction" icon="add" onPress={() => router.push('/transaction')} />
              <Button label="Load sample data" variant="ghost" icon="sparkles" onPress={loadSampleData} />
            </View>
          }
        />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <MonthSwitcher
        label={monthLabel(month)}
        onPrev={() => setMonth((m) => addMonths(m, -1))}
        onNext={() => setMonth((m) => addMonths(m, 1))}
        nextDisabled={isCurrent}
      />

      {/* Balance */}
      <Card style={{ marginTop: 8 }}>
        <Text style={[styles.label, { color: theme.muted }]}>Balance this month</Text>
        <Text style={[styles.balance, { color: summary.balance < 0 ? theme.expense : theme.text }]}>{fmt(summary.balance)}</Text>
        <View style={styles.split}>
          <View style={styles.splitItem}>
            <Text style={[styles.label, { color: theme.muted }]}>Income</Text>
            <Text style={[styles.splitValue, { color: theme.income }]}>{fmt(summary.income)}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <View style={styles.splitItem}>
            <Text style={[styles.label, { color: theme.muted }]}>Spent</Text>
            <Text style={[styles.splitValue, { color: theme.expense }]}>{fmt(summary.expenses)}</Text>
          </View>
        </View>
      </Card>

      {/* Budget */}
      {budget.state !== 'none' && (
        <Card style={{ marginTop: 12 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Monthly budget</Text>
            <Text style={[styles.label, { color: budgetColor, fontWeight: '700' }]}>{Math.round(budget.ratio * 100)}%</Text>
          </View>
          <ProgressBar ratio={budget.ratio} color={budgetColor} track={theme.subtle} />
          <Text style={[styles.note, { color: theme.muted }]}>
            {budget.remaining >= 0
              ? `${fmt(budget.remaining)} left of ${fmt(monthlyBudget, true)}`
              : `${fmt(-budget.remaining)} over your ${fmt(monthlyBudget, true)} budget`}
            {projection !== null && ` · on pace for ${fmt(projection, true)}`}
          </Text>
        </Card>
      )}

      {/* Categories */}
      <SectionTitle>Spending by category</SectionTitle>
      <Card>
        {categories.length === 0 ? (
          <Text style={[styles.note, { color: theme.muted, marginTop: 0 }]}>No spending in {monthLabel(month)}.</Text>
        ) : (
          <View style={styles.donutRow}>
            <DonutChart slices={categories.map((c) => ({ value: c.total, color: c.color }))} size={150} trackColor={theme.subtle}>
              <Text style={[styles.label, { color: theme.muted }]}>Spent</Text>
              <Text style={[styles.donutTotal, { color: theme.text }]}>{fmt(summary.expenses, true)}</Text>
            </DonutChart>
            <View style={styles.legend}>
              {categories.slice(0, 6).map((c) => (
                <View key={c.id} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: c.color }]} />
                  <Text style={[styles.legendLabel, { color: theme.text }]} numberOfLines={1}>
                    {c.label}
                  </Text>
                  <Text style={[styles.legendValue, { color: theme.muted }]}>{Math.round(c.share * 100)}%</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>

      {/* Daily */}
      <SectionTitle>Daily spending</SectionTitle>
      <Card>
        <BarChart
          values={daily}
          color={theme.primary}
          mutedColor={theme.primary + '66'}
          gridColor={theme.border}
          highlight={isCurrent ? dayOfMonth - 1 : undefined}
          reference={dailyBudget}
          referenceColor={theme.warning}
          ceiling={chartCeiling(daily, dailyBudget)}
        />
        <View style={styles.rowBetween}>
          <Text style={[styles.axis, { color: theme.muted }]}>1</Text>
          <Text style={[styles.axis, { color: theme.muted }]}>{daysInMonth(month)}</Text>
        </View>
        <Text style={[styles.note, { color: theme.muted }]}>
          {dailyBudget !== undefined && `Dashed line: daily budget of ${fmt(dailyBudget)}. `}
          {daily.some((v) => v > chartCeiling(daily, dailyBudget)) && 'A bar with a cap went off the chart.'}
        </Text>
      </Card>

      {/* Recent */}
      <SectionTitle>Recent</SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {recent.length === 0 ? (
          <Text style={[styles.note, { color: theme.muted }]}>No transactions in {monthLabel(month)}.</Text>
        ) : (
          recent.map((t) => (
            <TransactionRow key={t.id} t={t} currency={currency} onPress={() => router.push({ pathname: '/transaction', params: { id: t.id } })} />
          ))
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' },
  label: { fontSize: 13 },
  balance: { fontSize: 34, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  split: { flexDirection: 'row', marginTop: 16, alignItems: 'center' },
  splitItem: { flex: 1 },
  splitValue: { fontSize: 18, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginHorizontal: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  note: { fontSize: 13, marginTop: 10, lineHeight: 18 },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  donutTotal: { fontSize: 18, fontWeight: '800' },
  legend: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 14 },
  legendValue: { fontSize: 13, fontVariant: ['tabular-nums'] },
  axis: { fontSize: 11, marginTop: 4, marginBottom: -6 },
});
