import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { CmsPromoCard } from '@/components/cms/CmsPromoCard';
import { useSyncBarInset } from '@/components/cms/SyncBar';
import { CompactGoalRow } from '@/components/CompactGoalRow';
import { CompactScriptRow } from '@/components/CompactScriptRow';
import { MonthCalendar } from '@/components/MonthCalendar';
import { ProgressRing } from '@/components/ProgressRing';
import { Button, IconButton, ScreenHeader, SectionTitle, Segmented, useEdges } from '@/components/ui';
import { DashboardWidgets } from '@/components/widgets/DashboardWidgets';
import { useCms } from '@/context/CmsContext';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { durationLabel, excerpt, readingType, spokenSeconds } from '@/services/reading';
import { daysUntil, isPastDue } from '@/utils/dates';

export default function TodayScreen() {
  const colors = useColors();
  const edges = useEdges();
  const syncBar = useSyncBarInset();
  const { scripts, categories, goals, todos, updateScript, updateGoal } = useData();
  const { sleeping } = useCms();
  const [chosen, setChosen] = useState<'due' | 'recent'>('due');

  // Scripts finished long ago may be only in the CMS; they still count.
  const total = scripts.length + sleeping.missing;
  const finished = scripts.filter(s => s.status === 'completed').length + sleeping.missing;
  const tasksDone = todos.filter(t => t.completed).length;

  const lateScripts = scripts.filter(s => s.status !== 'completed' && isPastDue(s.deadline)).length;
  const lateTasks = todos.filter(t => !t.completed && isPastDue(t.dueDate)).length;
  const urgent = todos.filter(t => !t.completed && t.priority === 'high').length;
  const alert = [
    lateScripts && `${lateScripts} overdue ${lateScripts === 1 ? 'script' : 'scripts'}`,
    lateTasks && `${lateTasks} overdue ${lateTasks === 1 ? 'task' : 'tasks'}`,
    !lateTasks && urgent && `${urgent} high-priority ${urgent === 1 ? 'task' : 'tasks'}`,
  ].filter(Boolean).join(' and ');

  const recent = [...scripts].sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  const current = recent.find(s => s.status !== 'completed');
  const due = scripts
    .filter(s => s.deadline && s.status !== 'completed' && daysUntil(s.deadline) >= 0 && daysUntil(s.deadline) <= 7)
    .sort((a, b) => daysUntil(a.deadline!) - daysUntil(b.deadline!))
    .slice(0, 3);
  const tab = due.length ? chosen : 'recent';
  const listed = tab === 'due' ? due : recent.slice(0, 3);
  const activeGoals = goals.filter(g => !g.completed).slice(0, 3);
  const opening = current ? excerpt(current.notes) : '';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: edges.tabs + 32 + syncBar }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader title="Today" subtitle={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}>
        <IconButton icon="settings" label="Settings" onPress={() => router.push('/(tabs)/settings')} />
      </ScreenHeader>

      {!!alert && (
        <Pressable onPress={() => router.push(lateScripts ? '/(tabs)/scripts' : '/(tabs)/todos')} accessibilityRole="button" style={styles.alert}>
          <Text style={[styles.alertText, { color: lateScripts || lateTasks ? colors.destructive : colors.primary }]}>{alert}</Text>
          <Feather name="chevron-right" size={16} color={lateScripts || lateTasks ? colors.destructive : colors.primary} />
        </Pressable>
      )}

      {/* The script being worked on, as a page you can start reading right here. */}
      <View style={[styles.page, { backgroundColor: colors.card }]}>
        {current ? (
          <>
            <Pressable onPress={() => router.push(opening ? `/read/${current.id}` : `/script/${current.id}`)} accessibilityRole="button" accessibilityLabel={`${opening ? 'Read' : 'Write'} ${current.title}`} style={styles.pageText}>
              <Text style={[readingType(current.title, 25, { bold: true }), { color: colors.foreground }]} numberOfLines={3}>{current.title}</Text>
              <Text style={[readingType(opening, 17), { color: opening ? colors.foreground : colors.mutedForeground }]} numberOfLines={5}>{opening || 'Only a title so far. Write the first line.'}</Text>
            </Pressable>
            <View style={styles.pageActions}>
              {opening ? (
                <>
                  <Button icon="book-open" label="Read" onPress={() => router.push(`/read/${current.id}`)} />
                  <Button kind="quiet" label="Edit" onPress={() => router.push(`/script/${current.id}`)} />
                  <Text style={[styles.length, { color: colors.mutedForeground }]}>{durationLabel(spokenSeconds(current.notes))}</Text>
                </>
              ) : <Button icon="edit-3" label="Write" onPress={() => router.push(`/script/${current.id}`)} />}
            </View>
          </>
        ) : (
          <>
            <View style={styles.pageText}>
              <Text style={[readingType('', 25, { bold: true }), { color: colors.foreground }]}>{total ? 'Everything is finished.' : 'Your first script starts here.'}</Text>
              <Text style={[readingType('', 17), { color: colors.mutedForeground }]}>Write it once, then read it back or record with the teleprompter.</Text>
            </View>
            <View style={styles.pageActions}><Button icon="edit-3" label="New script" onPress={() => router.push('/script/new')} /></View>
          </>
        )}
      </View>

      <DashboardWidgets />

      {listed.length > 0 && (
        <>
          <SectionTitle action="All scripts" onAction={() => router.push('/(tabs)/scripts')}>Scripts</SectionTitle>
          <View style={styles.inset}>
            {due.length > 0 && <Segmented value={tab} onChange={setChosen} options={[{ value: 'due', label: `Due this week (${due.length})` }, { value: 'recent', label: 'Recent' }]} />}
            {listed.map((s, i) => <CompactScriptRow key={s.id} script={s} last={i === listed.length - 1} onPress={() => router.push(`/script/${s.id}`)} onStatusChange={status => void updateScript(s.id, { status })} />)}
          </View>
        </>
      )}

      {activeGoals.length > 0 && (
        <>
          <SectionTitle action="All goals" onAction={() => router.push('/(tabs)/goals')}>Goals</SectionTitle>
          <View style={[styles.group, { backgroundColor: colors.card }]}>
            {activeGoals.map(goal => (
              <CompactGoalRow
                key={goal.id} goal={goal} onPress={() => router.push('/(tabs)/goals')}
                onIncrement={() => void updateGoal(goal.id, { currentProgress: goal.currentProgress + 1, completed: goal.currentProgress + 1 >= goal.targetValue })}
              />
            ))}
          </View>
        </>
      )}

      {(total > 0 || todos.length > 0) && (
        <>
          <SectionTitle>Progress</SectionTitle>
          <View style={styles.progress}>
            <Progress label="Scripts" done={finished} of={total} color={colors.primary} />
            <Progress label="Tasks" done={tasksDone} of={todos.length} color={colors.completed} />
          </View>
        </>
      )}

      <SectionTitle>Calendar</SectionTitle>
      <MonthCalendar scripts={scripts} todos={todos} categories={categories} />

      <View style={{ height: 24 }} />
      <CmsPromoCard dismissible />
    </ScrollView>
  );
}

function Progress({ label, done, of, color }: { label: string; done: number; of: number; color: string }) {
  const colors = useColors();
  const pct = of ? Math.round((done / of) * 100) : 0;
  return (
    <View style={styles.progressItem} accessible accessibilityLabel={`${label}: ${done} of ${of} finished`}>
      <ProgressRing progress={pct} size={58} strokeWidth={5} color={color} backgroundColor={colors.muted} label={`${pct}%`} labelColor={colors.foreground} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.progressLabel, { color: colors.foreground }]}>{label}</Text>
        <Text style={[styles.length, { color: colors.mutedForeground }]}>{done} of {of}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  alert: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 20 },
  alertText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  page: { marginHorizontal: 16, marginTop: 6, marginBottom: 12, borderRadius: 26, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 20 },
  pageText: { gap: 10 },
  pageActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20 },
  length: { fontSize: 14, marginLeft: 6, fontFamily: 'Inter_400Regular' },
  inset: { paddingHorizontal: 20 },
  group: { marginHorizontal: 16, borderRadius: 18, overflow: 'hidden' },
  progress: { flexDirection: 'row', paddingHorizontal: 20, gap: 16 },
  progressItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressLabel: { fontSize: 16, marginLeft: 6, fontFamily: 'Inter_600SemiBold' },
});
