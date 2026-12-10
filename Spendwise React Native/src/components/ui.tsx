import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { getCategory } from '../data/categories';
import type { Transaction } from '../data/types';
import { formatMoney } from '../lib/money';
import { useTheme } from '../theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: theme.muted }]}>{children}</Text>
      {right}
    </View>
  );
}

export function ProgressBar({ ratio, color, track }: { ratio: number; color: string; track: string }) {
  return (
    <View style={[styles.track, { backgroundColor: track }]} accessibilityRole="progressbar" accessibilityValue={{ now: Math.round(ratio * 100), min: 0, max: 100 }}>
      <View style={[styles.fill, { backgroundColor: color, width: `${Math.min(ratio, 1) * 100}%` }]} />
    </View>
  );
}

export function MonthSwitcher({ label, onPrev, onNext, nextDisabled }: { label: string; onPrev: () => void; onNext: () => void; nextDisabled?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.monthRow}>
      <Pressable onPress={onPrev} hitSlop={12} accessibilityLabel="Previous month" style={styles.monthBtn}>
        <Ionicons name="chevron-back" size={20} color={theme.text} />
      </Pressable>
      <Text style={[styles.monthLabel, { color: theme.text }]}>{label}</Text>
      <Pressable onPress={onNext} disabled={nextDisabled} hitSlop={12} accessibilityLabel="Next month" style={[styles.monthBtn, nextDisabled && { opacity: 0.3 }]}>
        <Ionicons name="chevron-forward" size={20} color={theme.text} />
      </Pressable>
    </View>
  );
}

export function CategoryIcon({ id, size = 38 }: { id: string; size?: number }) {
  const c = getCategory(id);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.color + '22', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={c.icon} size={size * 0.5} color={c.color} />
    </View>
  );
}

export function TransactionRow({ t, currency, onPress }: { t: Transaction; currency: string; onPress?: () => void }) {
  const theme = useTheme();
  const c = getCategory(t.category);
  const income = t.type === 'income';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.subtle }]}
      accessibilityRole="button"
      accessibilityLabel={`${t.note || c.label}, ${income ? 'income' : 'expense'} ${formatMoney(t.amount, currency)}`}
    >
      <CategoryIcon id={t.category} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
          {t.note || c.label}
        </Text>
        <Text style={[styles.rowSub, { color: theme.muted }]} numberOfLines={1}>
          {c.label}
        </Text>
      </View>
      <Text style={[styles.amount, { color: income ? theme.income : theme.text }]}>
        {income ? '+' : '−'}
        {formatMoney(t.amount, currency)}
      </Text>
    </Pressable>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.subtle }]}>
        <Ionicons name={icon} size={30} color={theme.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: theme.muted }]}>{body}</Text>
      {action}
    </View>
  );
}

export function Button({ label, onPress, variant = 'primary', icon }: { label: string; onPress: () => void; variant?: 'primary' | 'ghost' | 'danger'; icon?: keyof typeof Ionicons.glyphMap }) {
  const theme = useTheme();
  const bg = variant === 'primary' ? theme.primary : 'transparent';
  const fg = variant === 'primary' ? theme.primaryText : variant === 'danger' ? theme.expense : theme.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: variant === 'primary' ? bg : theme.border, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10, paddingHorizontal: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 6 },
  monthBtn: { padding: 6 },
  monthLabel: { fontSize: 17, fontWeight: '700', minWidth: 150, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 13, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, gap: 8 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyBody: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1 },
  buttonText: { fontSize: 15, fontWeight: '700' },
});
