import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { getStreak } from '@/utils/activity';
import { WidgetCard } from './WidgetCard';

export function WritingStreakWidget() {
  const colors = useColors();
  const { activity } = useData();
  const { current, best, wroteToday } = getStreak(activity);

  const hint = wroteToday ? 'Done for today' : current > 0 ? 'Write today to keep it' : 'Write today to start one';

  return (
    <WidgetCard icon="edit-3" title="Writing streak" style={styles.fill}>
      <View style={styles.valueRow}>
        <Text style={[styles.value, { color: colors.foreground }]}>{current}</Text>
        <Text style={[styles.unit, { color: colors.mutedForeground }]}>{current === 1 ? 'day' : 'days'}</Text>
      </View>
      <Text style={[styles.meta, { color: colors.mutedForeground }]}>{hint}</Text>
      <Text style={[styles.meta, { color: colors.mutedForeground }]}>Best: {best}</Text>
    </WidgetCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  value: { fontSize: 34, letterSpacing: -1.2, fontFamily: 'Inter_700Bold' },
  unit: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  meta: { fontSize: 13, fontFamily: 'Inter_400Regular' },
});
