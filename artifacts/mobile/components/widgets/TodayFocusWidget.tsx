import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { daysUntil, dueLabel, isPastDue } from '@/utils/dates';
import { WidgetCard } from './WidgetCard';

interface FocusItem {
  id: string;
  type: 'script' | 'task';
  title: string;
  due: string | null;
  rank: number; // days until due; undated high-priority tasks follow today's work
}

const MAX_ITEMS = 3;

export function TodayFocusWidget() {
  const colors = useColors();
  const { scripts, todos, toggleTodo } = useData();

  const items: FocusItem[] = [
    ...scripts
      .filter(s => s.status !== 'completed' && s.deadline && daysUntil(s.deadline) <= 0)
      .map(s => ({ id: s.id, type: 'script' as const, title: s.title, due: s.deadline, rank: daysUntil(s.deadline!) })),
    ...todos
      .filter(t => !t.completed && ((t.dueDate && daysUntil(t.dueDate) <= 0) || t.priority === 'high'))
      .map(t => ({ id: t.id, type: 'task' as const, title: t.text, due: t.dueDate, rank: t.dueDate ? daysUntil(t.dueDate) : 0.5 })),
  ].sort((a, b) => a.rank - b.rank);
  const hidden = items.length - MAX_ITEMS;

  return (
    <WidgetCard
      icon="target"
      title="Today’s focus"
      right={hidden > 0 ? <Text style={[styles.meta, { color: colors.mutedForeground }]}>+{hidden} more</Text> : undefined}
    >
      {items.length === 0 ? (
        <Text style={[styles.empty, { color: colors.mutedForeground }]}>Nothing urgent today. A good time to write.</Text>
      ) : (
        items.slice(0, MAX_ITEMS).map(item => (
          <View key={`${item.type}-${item.id}`} style={styles.row}>
            {item.type === 'task' ? (
              <Pressable
                onPress={() => { Haptics.selectionAsync(); toggleTodo(item.id); }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: false }}
                accessibilityLabel={`Complete ${item.title}`}
                hitSlop={12}
                style={[styles.check, { borderColor: colors.mutedForeground }]}
              />
            ) : (
              <Feather name="file-text" size={18} color={colors.mutedForeground} style={styles.icon} />
            )}
            <Pressable
              style={styles.body}
              accessibilityRole="button"
              onPress={() => (item.type === 'script' ? router.push(`/script/${item.id}`) : router.push('/(tabs)/todos'))}
            >
              <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={1}>{item.title}</Text>
              <Text style={[styles.meta, { color: isPastDue(item.due) ? colors.destructive : colors.mutedForeground }]}>
                {item.due ? dueLabel(item.due) : 'High priority'}
              </Text>
            </Pressable>
          </View>
        ))
      )}
    </WidgetCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.75 },
  icon: { width: 20, textAlign: 'center' },
  body: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 16, fontFamily: 'Inter_500Medium' },
  meta: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  empty: { fontSize: 13, fontFamily: 'Inter_400Regular' },
});
