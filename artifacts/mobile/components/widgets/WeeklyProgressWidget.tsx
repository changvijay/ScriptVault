import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { lastSevenDays } from '@/utils/activity';
import { WidgetCard } from './WidgetCard';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const BAR_AREA = 64;

/** Items finished per day over the last 7 days. Tap or hover a day for its numbers. */
export function WeeklyProgressWidget() {
  const colors = useColors();
  const { activity } = useData();
  const [selected, setSelected] = useState<string | null>(null);

  const days = lastSevenDays(activity);
  const max = Math.max(1, ...days.map(d => d.done));
  const total = days.reduce((sum, d) => sum + d.done, 0);
  const active = days.find(d => d.key === selected);

  const summary = active
    ? `${active.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}: ${active.done} finished, ${active.writes} script ${active.writes === 1 ? 'edit' : 'edits'}`
    : total > 0
    ? `${total} finished in the last 7 days`
    : 'Finish a script or task to see it here';

  return (
    <WidgetCard icon="bar-chart-2" title="Weekly Progress">
      <Text style={[styles.summary, { color: colors.mutedForeground }]}>{summary}</Text>
      <View style={styles.chart}>
        {days.map((d, i) => (
          <Pressable
            key={d.key}
            style={styles.col}
            onPress={() => setSelected(selected === d.key ? null : d.key)}
            onHoverIn={() => setSelected(d.key)}
            onHoverOut={() => setSelected(null)}
            accessibilityRole="button"
            accessibilityLabel={`${d.date.toDateString()}: ${d.done} finished, ${d.writes} script edits`}
          >
            <View style={[styles.barArea, { borderBottomColor: colors.border }]}>
              {d.done > 0 && (
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(6, (d.done / max) * BAR_AREA),
                      backgroundColor: colors.primary,
                      opacity: active && active.key !== d.key ? 0.45 : 1,
                    },
                  ]}
                />
              )}
            </View>
            <Text
              style={[
                styles.day,
                i === 6
                  ? { color: colors.foreground, fontFamily: 'Inter_700Bold' }
                  : { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' },
              ]}
            >
              {DAY_LETTERS[d.date.getDay()]}
            </Text>
          </Pressable>
        ))}
      </View>
    </WidgetCard>
  );
}

const styles = StyleSheet.create({
  summary: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  chart: { flexDirection: 'row' },
  col: { flex: 1, alignItems: 'center', gap: 6 },
  barArea: { height: BAR_AREA + 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 1 },
  bar: { width: 20, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  day: { fontSize: 11 },
});
