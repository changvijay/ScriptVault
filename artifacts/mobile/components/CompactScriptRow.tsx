import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { StatusGlyph, StatusSheet } from '@/components/ui';
import { useColors } from '@/hooks/useColors';
import type { Script, ScriptStatus } from '@/types';
import { dueLabel, isPastDue } from '@/utils/dates';

export function CompactScriptRow({ script, onPress, onStatusChange, last }: { script: Script; onPress: () => void; onStatusChange: (status: ScriptStatus) => void; last?: boolean }) {
  const colors = useColors();
  const [picking, setPicking] = useState(false);
  const due = script.status !== 'completed' ? script.deadline : null;
  const press = () => { Haptics.selectionAsync(); onPress(); };
  return (
    <Pressable
      onPress={press}
      accessible={false}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, { opacity: pressed ? 0.55 : 1 }]}
    >
      <Pressable onPress={() => setPicking(true)} hitSlop={14} accessibilityRole="button" accessibilityLabel="Change status"><StatusGlyph status={script.status} /></Pressable>
      <Text onPress={press} accessibilityRole="button" style={[styles.title, { color: colors.foreground }]} numberOfLines={1}>{script.title}</Text>
      {due && <Text style={[styles.due, { color: isPastDue(due) ? colors.destructive : colors.mutedForeground }]}>{dueLabel(due)}</Text>}
      {picking && <StatusSheet status={script.status} onPick={onStatusChange} onClose={() => setPicking(false)} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54 },
  title: { flex: 1, fontSize: 16, letterSpacing: -0.2, fontFamily: 'Inter_500Medium' },
  due: { fontSize: 13, fontFamily: 'Inter_400Regular' },
});
