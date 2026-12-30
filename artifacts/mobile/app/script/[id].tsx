import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  Platform,
  ActivityIndicator,
  Image,
  Modal,
  Linking,
} from 'react-native';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData, generateId } from '@/context/DataContext';
import { CategoryBadge } from '@/components/CategoryBadge';
import { DatePickerModal } from '@/components/DatePickerModal';
import { AIAssistant } from '@/components/AIAssistant';
import { dayKey, daysUntil, parseDay } from '@/utils/dates';
import { Script, ScriptStatus } from '@/types';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { getAllProviderMeta } from '@/services/ai/providers';
import { AIProviderKey } from '@/services/ai/types';
import { useAI } from '@/context/AIContext';

const STATUS_OPTIONS: { value: ScriptStatus; label: string }[] = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ProviderDropdown() {
  const colors = useColors();
  const { configuredProviders, activeProvider, setActiveProvider, settings } = useAI();
  const allMeta = getAllProviderMeta();
  const [open, setOpen] = useState(false);

  if (configuredProviders.length === 0) return null;

  const activeMeta = activeProvider ? allMeta.find(m => m.key === activeProvider) : null;
  const activeCfg = activeProvider ? settings.providers[activeProvider] : null;
  const activeModelLabel = activeMeta && activeCfg
    ? activeMeta.models.find(m => m.id === activeCfg.selectedModel)?.label ?? activeCfg.selectedModel
    : '';

  const handleSelect = (key: AIProviderKey) => {
    setActiveProvider(key);
    setOpen(false);
    Haptics.selectionAsync();
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.dropdownBtnCompact, { backgroundColor: colors.muted, borderColor: colors.border }]}
      >
        {activeMeta && <View style={[styles.providerDot, { backgroundColor: activeMeta.color }]} />}
        <Text style={[styles.dropdownValueCompact, { color: colors.foreground, fontFamily: 'Inter_500Medium' }]} numberOfLines={1}>
          {activeModelLabel || activeMeta?.displayName || 'Select provider'}
        </Text>
        <Feather name="chevron-down" size={14} color={colors.mutedForeground} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.dropdownOverlay} onPress={() => setOpen(false)}>
          <View style={[styles.dropdownSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.dropdownSheetTitle, { color: colors.foreground, fontFamily: 'Inter_600SemiBold', borderBottomColor: colors.border }]}>
              AI Provider
            </Text>
            {configuredProviders.map(key => {
              const meta = allMeta.find(m => m.key === key)!;
              const cfg = settings.providers[key];
              const modelLabel = meta.models.find(m => m.id === cfg?.selectedModel)?.label ?? cfg?.selectedModel;
              const active = activeProvider === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => handleSelect(key)}
                  style={[
                    styles.dropdownOption,
                    {
                      backgroundColor: active ? meta.color + '15' : 'transparent',
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <View style={[styles.providerDot, { backgroundColor: meta.color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.dropdownOptionName, { color: colors.foreground, fontFamily: active ? 'Inter_600SemiBold' : 'Inter_400Regular' }]}>
                      {modelLabel}
                    </Text>
                    <Text style={[styles.dropdownOptionSub, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
                      {meta.displayName}
                    </Text>
                  </View>
                  {active && <Feather name="check" size={16} color={meta.color} />}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}


function formatDeadline(iso: string): string {
  const d = parseDay(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function ScriptEditorScreen() {
  const { id, prefillDate } = useLocalSearchParams<{ id: string; prefillDate?: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { scripts, categories, goals, createScript, updateScript, deleteScript, updateGoal } = useData();

  const isNew = id === 'new';
  const existing = isNew ? null : scripts.find(s => s.id === id) ?? null;

  // Form state
  const [title, setTitle] = useState(existing?.title ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [reference, setReference] = useState(existing?.reference ?? '');
  const [status, setStatus] = useState<ScriptStatus>(existing?.status ?? 'not_started');
  const [selectedCats, setSelectedCats] = useState<string[]>(existing?.categoryIds ?? []);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(existing?.goalId ?? null);
  const [deadline, setDeadline] = useState<Date | null>(
    existing?.deadline
      ? parseDay(existing.deadline)
      : prefillDate ? parseDay(prefillDate) : null,
  );

  // UI state
  const [saving, setSaving] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [catPickerVisible, setCatPickerVisible] = useState(false);
  const [goalPickerVisible, setGoalPickerVisible] = useState(false);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const bottomInset = Platform.OS === 'web' ? 34 : insets.bottom;

  const getDaysLeft = (d: Date) => {
    const diff = daysUntil(dayKey(d));
    if (diff < 0) return 'Overdue';
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return `In ${diff} days`;
  };

  // ── Save ──────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Title required', 'Please enter a title for this script.');
      return;
    }
    setSaving(true);
    try {
      const deadlineStr = deadline ? dayKey(deadline) : null;
      const data: Partial<Script> = {
        title: title.trim(),
        notes,
        reference,
        status,
        categoryIds: selectedCats,
        goalId: selectedGoalId || undefined,
        deadline: deadlineStr,
      };

      const oldGoalId = existing?.goalId;
      if (oldGoalId !== selectedGoalId) {
        if (oldGoalId) {
          const oldGoal = goals.find(g => g.id === oldGoalId);
          if (oldGoal) {
            const newProgress = Math.max(0, oldGoal.currentProgress - 1);
            await updateGoal(oldGoalId, {
              currentProgress: newProgress,
              completed: newProgress >= oldGoal.targetValue
            });
          }
        }
        if (selectedGoalId) {
          const newGoal = goals.find(g => g.id === selectedGoalId);
          if (newGoal) {
            const newProgress = newGoal.currentProgress + 1;
            await updateGoal(selectedGoalId, {
              currentProgress: newProgress,
              completed: newProgress >= newGoal.targetValue
            });
          }
        }
      }

      if (isNew) await createScript(data);
      else if (existing) await updateScript(existing.id, data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!existing) return;
    Alert.alert('Delete Script', 'Are you sure? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await deleteScript(existing.id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          router.back();
        },
      },
    ]);
  };

  const toggleCategory = (catId: string) => {
    setSelectedCats(prev => prev.includes(catId) ? prev.filter(c => c !== catId) : [...prev, catId]);
    Haptics.selectionAsync();
  };

  const statusColor = (s: ScriptStatus) =>
    s === 'completed' ? colors.completed : s === 'in_progress' ? colors.inProgress : colors.notStarted;

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: isNew ? 'New Script' : 'Edit Script',
          headerStyle: { backgroundColor: colors.background } as any,
          headerTitleStyle: { color: colors.foreground, fontFamily: 'Inter_600SemiBold' } as any,
          headerTintColor: colors.primary,
          headerRight: () => (
            <Pressable onPress={handleSave} disabled={saving}>
              {saving ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold', fontSize: 16, marginRight: 4 }}>
                  Save
                </Text>
              )}
            </Pressable>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: bottomInset + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Title */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <TextInput
            style={[styles.titleInput, { color: colors.foreground, fontFamily: 'Inter_700Bold' }]}
            value={title}
            onChangeText={setTitle}
            placeholder="Script title"
            placeholderTextColor={colors.mutedForeground}
            multiline
          />
        </View>

        {/* Status */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Status</Text>
          <View style={styles.statusRow}>
            {STATUS_OPTIONS.map(opt => {
              const active = status === opt.value;
              const sc = statusColor(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => { setStatus(opt.value); Haptics.selectionAsync(); }}
                  style={[styles.statusChip, { backgroundColor: active ? sc + '20' : colors.muted, borderColor: active ? sc : colors.border, borderRadius: 20 }]}
                >
                  <Text style={[styles.statusChipText, { color: active ? sc : colors.mutedForeground, fontFamily: active ? 'Inter_600SemiBold' : 'Inter_400Regular' }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Notes */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Notes</Text>
          <TextInput
            style={[styles.notesInput, { color: colors.foreground, fontFamily: 'Inter_400Regular', backgroundColor: colors.muted, borderRadius: colors.radius }]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Write your script notes here…"
            placeholderTextColor={colors.mutedForeground}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* AI Assistant */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>
              AI Assistant
            </Text>
            <ProviderDropdown />
          </View>
          <AIAssistant
            scriptContent={notes}
            onAccept={result => {
              setNotes(result);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }}
          />
        </View>

        {/* Reference */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Reference</Text>
            {!!reference.trim() && (
              <Pressable
                onPress={() => {
                  let url = reference.trim();
                  if (!url.startsWith('http://') && !url.startsWith('https://')) {
                    url = 'https://' + url;
                  }
                  Linking.openURL(url).catch(() => { });
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}
              >
                <Feather name="external-link" size={14} color={colors.primary} />
                <Text style={{ color: colors.primary, fontFamily: 'Inter_500Medium', fontSize: 13 }}>Open Link</Text>
              </Pressable>
            )}
          </View>
          <TextInput
            style={[styles.textInput, { color: colors.foreground, fontFamily: 'Inter_400Regular', backgroundColor: colors.muted, borderRadius: colors.radius }]}
            value={reference}
            onChangeText={setReference}
            placeholder="Source, link, or reference…"
            placeholderTextColor={colors.mutedForeground}
          />
        </View>

        {/* Categories & Linked Goal */}
        <View style={[styles.section, { borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'flex-start', gap: 20 }]}>

          {/* Categories */}
          <View style={{ flex: 1, gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Categories</Text>
              <Pressable onPress={() => setCatPickerVisible(!catPickerVisible)}>
                <Feather name={catPickerVisible ? 'chevron-up' : 'chevron-down'} size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
            {selectedCats.length > 0 && (
              <View style={styles.catBadges}>
                {categories.filter(c => selectedCats.includes(c.id)).map(cat => (
                  <CategoryBadge key={cat.id} name={cat.name} color={cat.color} />
                ))}
              </View>
            )}
            {catPickerVisible && (
              <View style={{ gap: 8, marginTop: 4 }}>
                {categories.length === 0 ? (
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular', fontSize: 13 }}>
                    No categories yet
                  </Text>
                ) : (
                  categories.map(cat => {
                    const selected = selectedCats.includes(cat.id);
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => toggleCategory(cat.id)}
                        style={[styles.catOption, { backgroundColor: selected ? cat.color + '15' : colors.muted, borderColor: selected ? cat.color : colors.border, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 6 }]}
                      >
                        <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                        <Text style={[styles.catOptionText, { color: colors.foreground, fontFamily: 'Inter_400Regular', fontSize: 13 }]} numberOfLines={1}>{cat.name}</Text>
                        {selected && <Feather name="check" size={14} color={cat.color} />}
                      </Pressable>
                    );
                  })
                )}
              </View>
            )}
          </View>

          {/* Linked Goal */}
          <View style={{ flex: 1, gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Linked Goal</Text>
              <Pressable onPress={() => setGoalPickerVisible(!goalPickerVisible)}>
                <Feather name={goalPickerVisible ? 'chevron-up' : 'chevron-down'} size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
            {selectedGoalId && (
              <View>
                {goals.filter(g => g.id === selectedGoalId).map(goal => (
                  <View key={goal.id} style={[styles.catOption, { backgroundColor: colors.primary + '15', borderColor: colors.primary, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 6 }]}>
                    <Feather name="target" size={12} color={colors.primary} />
                    <Text style={[styles.catOptionText, { color: colors.foreground, fontFamily: 'Inter_500Medium', fontSize: 13 }]} numberOfLines={1}>{goal.title}</Text>
                    <Pressable onPress={() => setSelectedGoalId(null)}>
                      <Feather name="x-circle" size={16} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
            {goalPickerVisible && (
              <View style={{ gap: 8, marginTop: 4 }}>
                {goals.length === 0 ? (
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Inter_400Regular', fontSize: 13 }}>
                    No goals available
                  </Text>
                ) : (
                  goals.map(goal => {
                    const selected = selectedGoalId === goal.id;
                    return (
                      <Pressable
                        key={goal.id}
                        onPress={() => {
                          setSelectedGoalId(goal.id);
                          setGoalPickerVisible(false);
                        }}
                        style={[styles.catOption, { backgroundColor: selected ? colors.primary + '15' : colors.muted, borderColor: selected ? colors.primary : colors.border, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 6 }]}
                      >
                        <Feather name="target" size={12} color={selected ? colors.primary : colors.mutedForeground} />
                        <Text style={[styles.catOptionText, { color: colors.foreground, fontFamily: 'Inter_400Regular', fontSize: 13 }]} numberOfLines={1}>
                          {goal.title}
                        </Text>
                        {selected && <Feather name="check" size={14} color={colors.primary} />}
                      </Pressable>
                    );
                  })
                )}
              </View>
            )}
          </View>

        </View>

        {/* Deadline */}
        <View style={[styles.section, { borderBottomColor: colors.border }]}>
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Deadline</Text>
          <View style={styles.rowBetween}>
            <Pressable
              onPress={() => setDatePickerVisible(true)}
              style={[
                styles.dateBtn,
                {
                  backgroundColor: deadline ? colors.primary + '15' : colors.muted,
                  borderColor: deadline ? colors.primary : 'transparent',
                  borderWidth: 1,
                  borderRadius: 12,
                  flex: 1,
                  height: 52
                }
              ]}
            >
              <Feather name="calendar" size={16} color={deadline ? colors.primary : colors.mutedForeground} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: deadline ? colors.primary : colors.mutedForeground, fontFamily: 'Inter_500Medium', fontSize: 15 }}>
                  {deadline ? formatDeadline(deadline.toISOString()) : 'Set a deadline'}
                </Text>
                {deadline && (
                  <Text style={{ color: colors.primary, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 }}>
                    {getDaysLeft(deadline)}
                  </Text>
                )}
              </View>
            </Pressable>
            {deadline && (
              <Pressable onPress={() => setDeadline(null)} style={[styles.clearBtn, { backgroundColor: colors.primary + '15' }]}>
                <Feather name="x" size={16} color={colors.primary} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Delete */}
        {!isNew && (
          <View style={[styles.section, { borderBottomColor: 'transparent' }]}>
            <Pressable
              onPress={handleDelete}
              style={[styles.deleteBtn, { borderColor: colors.destructive + '60', borderRadius: colors.radius }]}
            >
              <Feather name="trash-2" size={16} color={colors.destructive} />
              <Text style={{ color: colors.destructive, fontFamily: 'Inter_500Medium', fontSize: 15 }}>
                Delete Script
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <DatePickerModal
        visible={datePickerVisible}
        date={deadline}
        blockPastDates={true}
        onConfirm={d => { setDeadline(d); setDatePickerVisible(false); }}
        onClose={() => setDatePickerVisible(false)}
      />

    </>
  );
}

const styles = StyleSheet.create({

  dropdownBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  dropdownValueCompact: {
    fontSize: 12,
    maxWidth: 120
  },
  dropdownOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  dropdownSheet: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dropdownSheetTitle: {
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dropdownOptionName: { fontSize: 15 },
  dropdownOptionSub: { fontSize: 12, marginTop: 2 },
  providerDot: { width: 8, height: 8, borderRadius: 4 },

  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    gap: 10,
  },
  fieldLabel: {
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  titleInput: {
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 33,
    minHeight: 40,
  },
  notesInput: {
    fontSize: 15,
    lineHeight: 23,
    padding: 14,
    minHeight: 120,
  },
  textInput: {
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statusRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statusChip: { paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1 },
  statusChipText: { fontSize: 13 },
  catBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catOption: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1 },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  catOptionText: { flex: 1, fontSize: 15 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  clearBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },

  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderWidth: 1 },
});
