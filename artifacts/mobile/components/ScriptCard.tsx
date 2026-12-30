import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { IconButton, STATUS_LABELS, StatusGlyph, StatusSheet } from '@/components/ui';
import { useColors } from '@/hooks/useColors';
import { durationLabel, excerpt, readingType, spokenSeconds } from '@/services/reading';
import type { Category, Folder, Script, ScriptStatus } from '@/types';
import { dueLabel, isPastDue } from '@/utils/dates';

interface Props {
  script: Script;
  categories: Category[];
  /** Shown when the list mixes folders, as search does. */
  folder?: Folder;
  onPress: () => void;
  onStatusChange?: (status: ScriptStatus) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onLongPress?: () => void;
}

/** A script in a list: its title, how it opens, and how long it takes to say. */
export function ScriptCard({ script, categories, folder, onPress, onStatusChange, selectionMode, selected, onSelect, onLongPress }: Props) {
  const colors = useColors();
  const [picking, setPicking] = useState(false);
  const opening = excerpt(script.notes);
  const open = script.status !== 'completed';
  const overdue = open && isPastDue(script.deadline);
  const tags = [...(folder ? [folder] : []), ...categories.filter(c => script.categoryIds.includes(c.id))];
  const link = script.reference.trim();

  const press = () => { Haptics.selectionAsync(); (selectionMode && onSelect ? onSelect : onPress)(); };
  const hold = onLongPress && (() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLongPress(); });

  // The title is the button for screen readers, so the smaller buttons in the row stay reachable.
  return (
    <Pressable
      onPress={press}
      onLongPress={hold}
      delayLongPress={400}
      accessible={false}
      style={({ pressed }) => [styles.row, { backgroundColor: selected || pressed ? colors.card : 'transparent' }]}
    >
      <Pressable
        onPress={selectionMode ? onSelect : onStatusChange && (() => { Haptics.selectionAsync(); setPicking(true); })}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={selectionMode ? 'Select' : `Status: ${STATUS_LABELS[script.status]}. Change`}
        style={styles.glyph}
      >
        {selectionMode ? (
          <View style={[styles.check, { borderColor: selected ? colors.primary : colors.notStarted, backgroundColor: selected ? colors.primary : 'transparent' }]}>
            {selected && <Feather name="check" size={14} color={colors.primaryForeground} />}
          </View>
        ) : <StatusGlyph status={script.status} />}
      </Pressable>

      <View style={[styles.body, { borderBottomColor: colors.border }]}>
        <View style={styles.main}>
          <Text onPress={press} onLongPress={hold} accessibilityRole="button" accessibilityState={selectionMode ? { selected } : undefined} style={[styles.title, { color: colors.foreground }]} numberOfLines={2}>{script.title}</Text>
          {!!opening && <Text style={[readingType(opening, 15), { color: colors.mutedForeground }]} numberOfLines={2}>{opening}</Text>}
          <View style={styles.meta}>
            {open && script.deadline && <Text style={[styles.metaText, { color: overdue ? colors.destructive : colors.primary, fontFamily: 'Inter_600SemiBold' }]}>{dueLabel(script.deadline)}</Text>}
            {!!opening && <Text style={[styles.metaText, { color: colors.mutedForeground }]}>{durationLabel(spokenSeconds(script.notes))}</Text>}
            {tags.map(t => (
              <View key={t.id} style={styles.tag}>
                <View style={[styles.dot, { backgroundColor: t.color }]} />
                <Text style={[styles.metaText, { color: colors.mutedForeground }]} numberOfLines={1}>{t.name}</Text>
              </View>
            ))}
            {!!link && (
              <Pressable hitSlop={12} accessibilityRole="link" accessibilityLabel="Open the reference" onPress={() => void Linking.openURL(/^https?:\/\//.test(link) ? link : `https://${link}`).catch(() => {})}>
                <Feather name="link-2" size={15} color={colors.primary} />
              </Pressable>
            )}
          </View>
        </View>
        {!!opening && !selectionMode && <IconButton icon="book-open" label={`Read ${script.title}`} color={colors.primary} onPress={() => router.push(`/read/${script.id}`)} />}
      </View>

      {picking && onStatusChange && <StatusSheet status={script.status} onPick={onStatusChange} onClose={() => setPicking(false)} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingLeft: 20 },
  glyph: { paddingTop: 18, paddingRight: 14 },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.75, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingRight: 10, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, gap: 4 },
  title: { fontSize: 17, lineHeight: 24, letterSpacing: -0.3, fontFamily: 'Inter_600SemiBold' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4, marginTop: 3 },
  metaText: { fontSize: 13, flexShrink: 1, fontFamily: 'Inter_400Regular' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 160 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
