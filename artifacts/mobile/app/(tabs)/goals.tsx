import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  TextInput,
  Alert,
} from 'react-native';
import { useColors } from '@/hooks/useColors';
import { FilterChip } from '@/components/FilterChip';
import { Button, NewButton, Row, ScreenHeader, SectionTitle, Sheet, useEdges } from '@/components/ui';
import { useData } from '@/context/DataContext';
import { useSyncBarInset } from '@/components/cms/SyncBar';
import { GoalCard } from '@/components/GoalCard';
import { EmptyState } from '@/components/EmptyState';
import { DatePickerModal } from "@/components/DatePickerModal";
import { Feather } from '@expo/vector-icons';
import { Goal } from '@/types';
import { dayKey, parseDay } from '@/utils/dates';
import * as Haptics from 'expo-haptics';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

type GoalMode = 'create' | 'edit';

interface GoalForm {
  title: string;
  targetValue: string;
  currentProgress: string;
  deadline: Date | null;
}

const QUICK_TEMPLATES = [
  'Complete 10 scripts this month',
  'Finish 3 scripts this week',
  'Write for 30 minutes every day',
  'Complete 5 scripts in progress',
];

export default function GoalsScreen() {
  const colors = useColors();
  const edges = useEdges();
  const { goals, createGoal, updateGoal, deleteGoal } = useData();
  const syncBar = useSyncBarInset();

  const [modalVisible, setModalVisible] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [mode, setMode] = useState<GoalMode>('create');
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [form, setForm] = useState<GoalForm>({
    title: '',
    targetValue: '10',
    currentProgress: '0',
    deadline: null,
  });


  const active = goals.filter(g => !g.completed);
  const completed = goals.filter(g => g.completed);

  const openCreate = () => {
    setMode('create');
    setEditingGoal(null);
    setForm({ title: '', targetValue: '10', currentProgress: '0', deadline: null });
    setModalVisible(true);
  };

  const openEdit = (goal: Goal) => {
    setMode('edit');
    setEditingGoal(goal);
    setForm({
      title: goal.title,
      targetValue: String(goal.targetValue),
      currentProgress: String(goal.currentProgress),
      deadline: goal.deadline ? parseDay(goal.deadline) : null,
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) return;
    const target = parseInt(form.targetValue) || 1;
    const progress = parseInt(form.currentProgress) || 0;
    const deadlineStr = form.deadline
      ? dayKey(form.deadline)
      : null;

    if (mode === 'create') {
      await createGoal({
        title: form.title.trim(),
        targetValue: target,
        currentProgress: progress,
        deadline: deadlineStr,
      });
    } else if (editingGoal) {
      await updateGoal(editingGoal.id, {
        title: form.title.trim(),
        targetValue: target,
        currentProgress: progress,
        deadline: deadlineStr,
        completed: progress >= target,
      });
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setModalVisible(false);
  };

  const handleDelete = () => {
    if (!editingGoal) return;
    Alert.alert('Delete Goal', 'Are you sure you want to delete this goal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteGoal(editingGoal.id);
          setModalVisible(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  };

  const formatDeadline = (d: Date) =>
    `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Goals" subtitle={goals.length ? `${active.length} active${completed.length ? `, ${completed.length} done` : ''}` : undefined} />

      <FlatList
        data={[...active, ...completed]}
        keyExtractor={g => g.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: edges.tabs + 100 + syncBar }}
        ListEmptyComponent={
          <EmptyState
            icon="flag"
            title="No goals yet"
            subtitle="Set personal goals to track your scripting progress"
          />
        }
        renderItem={({ item, index }) => {
          const isFirstCompleted = index === active.length;
          return (
            <>
              {isFirstCompleted && completed.length > 0 && (
                <SectionTitle>Done</SectionTitle>
              )}
              <GoalCard
                goal={item}
                onPress={() => openEdit(item)}
                onIncrement={() => {
                  const newProgress = item.currentProgress + 1;
                  updateGoal(item.id, {
                    currentProgress: newProgress,
                    completed: newProgress >= item.targetValue,
                  });
                }}
              />
            </>
          );
        }}
      />

      <NewButton label="New goal" bottom={edges.tabs + 20 + syncBar} onPress={openCreate} />

      {modalVisible && (
        <Sheet
          title={mode === 'create' ? 'New goal' : 'Edit goal'} onClose={() => setModalVisible(false)}
          action={<Pressable onPress={() => void handleSave()} disabled={!form.title.trim()} hitSlop={12} accessibilityRole="button"><Text style={[styles.save, { color: form.title.trim() ? colors.primary : colors.notStarted }]}>Save</Text></Pressable>}
        >
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.foreground }]} value={form.title} onChangeText={t => setForm(f => ({ ...f, title: t }))}
            placeholder="What do you want to reach?" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Goal"
          />
          {mode === 'create' && !form.title && (
            <View style={styles.templates}>
              {QUICK_TEMPLATES.map(t => <FilterChip key={t} label={t} active={false} onPress={() => setForm(f => ({ ...f, title: t }))} />)}
            </View>
          )}
          <View style={styles.row}>
            {([['Target', 'targetValue'], ['Done so far', 'currentProgress']] as const).map(([label, key]) => (
              <View key={key} style={styles.number}>
                <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
                <TextInput style={[styles.input, { backgroundColor: colors.background, color: colors.foreground }]} value={form[key]} onChangeText={t => setForm(f => ({ ...f, [key]: t }))} keyboardType="numeric" accessibilityLabel={label} />
              </View>
            ))}
          </View>
          <Row
            icon="calendar" label="Deadline" value={form.deadline ? formatDeadline(form.deadline) : 'None'} last onPress={() => setDatePickerVisible(true)}
            right={form.deadline ? <Pressable onPress={() => setForm(f => ({ ...f, deadline: null }))} hitSlop={14} accessibilityRole="button" accessibilityLabel="Remove the deadline"><Feather name="x-circle" size={18} color={colors.notStarted} /></Pressable> : undefined}
          />
          {mode === 'edit' && <Button kind="danger" icon="trash-2" label="Delete goal" onPress={handleDelete} />}
          <DatePickerModal
            visible={datePickerVisible} date={form.deadline} blockPastDates={true}
            onConfirm={d => { setForm(f => ({ ...f, deadline: d })); setDatePickerVisible(false); }}
            onClose={() => setDatePickerVisible(false)}
          />
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  save: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  input: { minHeight: 52, borderRadius: 14, paddingHorizontal: 14, fontSize: 17, fontFamily: 'Inter_400Regular' },
  templates: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  number: { flex: 1, minWidth: 0, gap: 8 },
  label: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
});
