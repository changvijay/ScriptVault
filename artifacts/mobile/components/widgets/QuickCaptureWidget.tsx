import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { WidgetCard } from './WidgetCard';

type CaptureKind = 'script' | 'task';

export function QuickCaptureWidget() {
  const colors = useColors();
  const { createScript, createTodo, loading } = useData();
  const [kind, setKind] = useState<CaptureKind>('script');
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const canSave = text.trim().length > 0 && !loading;

  const save = async () => {
    const value = text.trim();
    if (!canSave) return;
    setText('');
    if (kind === 'script') await createScript({ title: value });
    else await createTodo({ text: value });
    setSaved(kind === 'script' ? 'Saved to Scripts' : 'Added to To-Do');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <WidgetCard
      icon="zap"
      title="Quick capture"
      right={
        <View style={[styles.toggle, { backgroundColor: colors.muted }]}>
          {(['script', 'task'] as const).map(k => (
            <Pressable
              key={k}
              onPress={() => { setKind(k); setSaved(null); }}
              accessibilityRole="button"
              accessibilityState={{ selected: kind === k }}
              hitSlop={6}
              style={[styles.toggleBtn, kind === k && { backgroundColor: colors.background }]}
            >
              <Text style={[styles.toggleText, { color: kind === k ? colors.foreground : colors.mutedForeground }]}>
                {k === 'script' ? 'Script' : 'Task'}
              </Text>
            </Pressable>
          ))}
        </View>
      }
    >
      <View style={styles.row}>
        <TextInput
          value={text}
          onChangeText={t => { setText(t); setSaved(null); }}
          onSubmitEditing={save}
          returnKeyType="done"
          placeholder={kind === 'script' ? 'Script idea…' : 'Something to do…'}
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel={kind === 'script' ? 'New script title' : 'New task'}
          style={[styles.input, { color: colors.foreground, backgroundColor: colors.background }]}
        />
        <Pressable
          onPress={save}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel="Save"
          style={[styles.addBtn, { backgroundColor: canSave ? colors.primary : colors.muted }]}
        >
          <Feather name="plus" size={20} color={canSave ? colors.primaryForeground : colors.mutedForeground} />
        </Pressable>
      </View>
      {saved && <Text style={[styles.saved, { color: colors.mutedForeground }]}>✓ {saved}</Text>}
    </WidgetCard>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', borderRadius: 8, padding: 2 },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  toggleText: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minWidth: 0, height: 48, borderRadius: 24, paddingHorizontal: 18, fontSize: 16, fontFamily: 'Inter_400Regular' },
  addBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  saved: { fontSize: 12, fontFamily: 'Inter_400Regular' },
});
