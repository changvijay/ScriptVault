import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { daysUntil, parseDay } from '@/utils/dates';
import { WidgetCard } from './WidgetCard';

export function NextDeadlineWidget() {
  const colors = useColors();
  const { scripts, todos, goals } = useData();

  const next = [
    ...scripts.filter(s => s.status !== 'completed').map(s => ({ kind: 'Script', title: s.title, day: s.deadline, open: () => router.push(`/script/${s.id}`) })),
    ...todos.filter(t => !t.completed).map(t => ({ kind: 'Task', title: t.text, day: t.dueDate, open: () => router.push('/(tabs)/todos') })),
    ...goals.filter(g => !g.completed).map(g => ({ kind: 'Goal', title: g.title, day: g.deadline, open: () => router.push('/(tabs)/goals') })),
  ]
    .flatMap(item => (item.day && daysUntil(item.day) >= 0 ? [{ ...item, day: item.day, days: daysUntil(item.day) }] : []))
    .sort((a, b) => a.days - b.days)[0];

  if (!next) {
    return (
      <WidgetCard icon="clock" title="Next deadline" style={styles.fill}>
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>No upcoming deadlines. Add one to a script, task or goal.</Text>
      </WidgetCard>
    );
  }

  const date = parseDay(next.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <Pressable onPress={next.open} accessibilityRole="button" style={styles.fill}>
      <WidgetCard icon="clock" title="Next deadline" style={styles.fill}>
        <View style={styles.valueRow}>
          <Text style={[styles.value, { color: colors.foreground }]}>{next.days === 0 ? 'Today' : next.days}</Text>
          {next.days > 0 && <Text style={[styles.unit, { color: colors.mutedForeground }]}>{next.days === 1 ? 'day left' : 'days left'}</Text>}
        </View>
        <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={1}>{next.title}</Text>
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>{next.kind}, {date}</Text>
      </WidgetCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  value: { fontSize: 34, letterSpacing: -1.2, fontFamily: 'Inter_700Bold' },
  unit: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  title: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  meta: { fontSize: 13, fontFamily: 'Inter_400Regular' },
});
