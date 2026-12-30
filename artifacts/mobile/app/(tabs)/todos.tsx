import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  TextInput,
  type TextInputInstance,
  Modal,
  ScrollView,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { dayKey, dueLabel, isPastDue, parseDay } from '@/utils/dates';
import { useLocalSearchParams, router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { IconButton, NewButton, Row, ScreenHeader, Segmented, Sheet, useEdges } from '@/components/ui';
import { useData } from '@/context/DataContext';
import { useSyncBarInset } from '@/components/cms/SyncBar';
import { EmptyState } from '@/components/EmptyState';
import { DatePickerModal } from '@/components/DatePickerModal';
import { Feather } from '@expo/vector-icons';
import { TodoItem } from '@/types';
import * as Haptics from 'expo-haptics';

type Priority = TodoItem['priority'];
type FilterType = 'all' | 'active' | 'completed';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function isOverdue(dueDate: string | null, completed: boolean): boolean {
  if (!dueDate || completed) return false;
  return isPastDue(dueDate);
}

// ─── Todo row ──────────────────────────────────────────────────────────────
function TodoRow({
  item,
  colors,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: TodoItem;
  colors: ReturnType<typeof useColors>;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const overdue = isOverdue(item.dueDate, item.completed);
  return (
    <Pressable
      onPress={onEdit}
      accessible={false}
      style={({ pressed }) => [styles.todoRow, { opacity: pressed ? 0.55 : 1 }]}
    >
      <Pressable
        onPress={onToggle} hitSlop={14} accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }} accessibilityLabel={item.text}
        style={[styles.checkbox, { borderColor: item.completed ? colors.completed : item.priority === 'high' ? colors.destructive : item.priority === 'medium' ? colors.primary : colors.notStarted, backgroundColor: item.completed ? colors.completed : 'transparent' }]}
      >
        {item.completed && <Feather name="check" size={14} color={colors.background} />}
      </Pressable>
      <View style={[styles.todoBody, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text onPress={onEdit} accessibilityRole="button" style={[styles.todoText, { color: item.completed ? colors.mutedForeground : colors.foreground, textDecorationLine: item.completed ? 'line-through' : 'none' }]} numberOfLines={3}>{item.text}</Text>
          {!item.completed && (item.dueDate || item.priority === 'high') && (
            <View style={styles.todoMeta}>
              {item.priority === 'high' && <Text style={[styles.metaText, { color: colors.destructive }]}>High priority</Text>}
              {item.dueDate && <Text style={[styles.metaText, { color: overdue ? colors.destructive : colors.mutedForeground }]}>{dueLabel(item.dueDate)}</Text>}
            </View>
          )}
        </View>
        <Pressable onPress={onDelete} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${item.text}`} style={{ padding: 6 }}>
          <Feather name="trash-2" size={17} color={colors.notStarted} />
        </Pressable>
      </View>
    </Pressable>
  );
}

// ─── Add / Edit modal ──────────────────────────────────────────────────────
// Redesigned for keyboard ergonomics:
//  - Header (Cancel / Title / Save) is FIXED — never pushed offscreen by the keyboard
//  - Body scrolls independently in a ScrollView with keyboardShouldPersistTaps="handled"
//    so priority chips / due-date button are tappable without a throwaway dismiss-tap
//  - Sheet has a max-height instead of auto-grow, so it behaves predictably with KAV
function TodoModal({
  visible,
  colors,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  colors: ReturnType<typeof useColors>;
  initial?: Partial<TodoItem>;
  onClose: () => void;
  onSave: (data: Partial<TodoItem>) => void;
}) {
  const [text, setText] = useState(initial?.text ?? '');
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? 'medium');
  const [dueDate, setDueDate] = useState<Date | null>(
    initial?.dueDate ? parseDay(initial.dueDate) : null,
  );
  const [datePicker, setDatePicker] = useState(false);

  // Reset when modal opens
  useEffect(() => {
    if (visible) {
      setText(initial?.text ?? '');
      setPriority(initial?.priority ?? 'medium');
      setDueDate(initial?.dueDate ? parseDay(initial.dueDate) : null);
    }
  }, [visible]);

  const canSave = !!text.trim();

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      text: text.trim(),
      priority,
      dueDate: dueDate ? dayKey(dueDate) : null,
    });
    onClose();
  };

  const isEditing = !!initial?.id;

  if (!visible) return null;
  return (
    <Sheet
      title={isEditing ? 'Edit task' : 'New task'} onClose={onClose}
      action={<Pressable onPress={handleSave} disabled={!canSave} hitSlop={12} accessibilityRole="button"><Text style={[styles.save, { color: canSave ? colors.primary : colors.notStarted }]}>Save</Text></Pressable>}
    >
      <TextInput
        style={[styles.todoInput, { color: colors.foreground, backgroundColor: colors.background }]}
        value={text} onChangeText={setText} placeholder="What needs to be done?" placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Task" multiline autoFocus blurOnSubmit={false} returnKeyType="done"
      />
      <Text style={[styles.label, { color: colors.foreground }]}>Priority</Text>
      <Segmented on="card" value={priority} onChange={setPriority} options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
      <Row
        icon="calendar" label="Due date" last onPress={() => setDatePicker(true)}
        value={dueDate ? `${MONTHS[dueDate.getMonth()]} ${dueDate.getDate()}, ${dueDate.getFullYear()}` : 'None'}
        right={dueDate ? <Pressable onPress={() => setDueDate(null)} hitSlop={14} accessibilityRole="button" accessibilityLabel="Remove the due date"><Feather name="x-circle" size={18} color={colors.notStarted} /></Pressable> : undefined}
      />
      <DatePickerModal visible={datePicker} date={dueDate} blockPastDates={true} onConfirm={d => { setDueDate(d); setDatePicker(false); }} onClose={() => setDatePicker(false)} />
    </Sheet>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────
export default function TodosScreen() {
  const colors = useColors();
  const edges = useEdges();
  const { todos, createTodo, updateTodo, deleteTodo, deleteTodos, toggleTodo } = useData();
  const syncBar = useSyncBarInset();

  const [filter, setFilter] = useState<FilterType>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [search, setSearch] = useState('');

  const { prefillDate } = useLocalSearchParams<{ prefillDate?: string }>();

  useEffect(() => {
    if (prefillDate) {
      setEditingTodo({ dueDate: prefillDate } as Partial<TodoItem> as any);
      setModalVisible(true);
      router.setParams({ prefillDate: '' });
    }
  }, [prefillDate]);


  const filtered = useMemo(() => {
    let list = [...todos];
    if (filter === 'active') list = list.filter(t => !t.completed);
    if (filter === 'completed') list = list.filter(t => t.completed);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        t => (t.text || '').toLowerCase().includes(q)
      );
    }
    const priorityOrder: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
    list.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
      if (pDiff !== 0) return pDiff;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });
    return list;
  }, [todos, filter, search]);

  const stats = useMemo(() => ({
    total: todos.length,
    active: todos.filter(t => !t.completed).length,
    completed: todos.filter(t => t.completed).length,
    overdue: todos.filter(t => isOverdue(t.dueDate, t.completed)).length,
  }), [todos]);

  const openEdit = (todo: TodoItem) => {
    setEditingTodo(todo);
    setModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const openAdd = () => {
    setEditingTodo(null);
    setModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleSave = async (data: Partial<TodoItem>) => {
    if (editingTodo) {
      await updateTodo(editingTodo.id, data);
    } else {
      await createTodo(data);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete Task', 'Remove this task?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          await deleteTodo(id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  };

  const handleClearCompleted = () => {
    const completed = todos.filter(t => t.completed);
    if (completed.length === 0) return;
    Alert.alert('Clear completed tasks?', `Remove ${completed.length} completed task${completed.length > 1 ? 's' : ''}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear', style: 'destructive',
        onPress: async () => {
          await deleteTodos(completed.map(t => t.id));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Tasks" subtitle={stats.total > 0 ? `${stats.active} to do${stats.overdue > 0 ? `, ${stats.overdue} overdue` : ''}` : undefined}>
        {stats.completed > 0 && <IconButton icon="trash-2" label="Clear completed tasks" onPress={handleClearCompleted} />}
        <IconButton icon="search" label="Search tasks" active={showSearch} onPress={() => { setShowSearch(!showSearch); setSearch(''); }} />
      </ScreenHeader>
      {showSearch && (
        <View style={[styles.search, { backgroundColor: colors.card }]}>
          <Feather name="search" size={17} color={colors.mutedForeground} />
          <TextInput autoFocus style={[styles.searchInput, { color: colors.foreground }]} placeholder="Search tasks" placeholderTextColor={colors.mutedForeground} value={search} onChangeText={setSearch} accessibilityLabel="Search tasks" returnKeyType="search" />
          {search.length > 0 && <Pressable onPress={() => setSearch('')} hitSlop={14} accessibilityRole="button" accessibilityLabel="Clear search"><Feather name="x-circle" size={17} color={colors.mutedForeground} /></Pressable>}
        </View>
      )}
      {stats.total > 0 && (
        <View style={styles.filters}>
          <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: `All ${stats.total}` }, { value: 'active', label: `To do ${stats.active}` }, { value: 'completed', label: `Done ${stats.completed}` }]} />
        </View>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={search ? 'search' : 'check-square'}
          title={
            search
              ? 'No matching tasks'
              : filter === 'completed'
              ? 'No completed tasks'
              : filter === 'active'
              ? 'No active tasks'
              : 'No tasks yet'
          }
          subtitle={
            search
              ? 'Try a different keyword or clear your search'
              : filter === 'all'
              ? 'Tap + to add your first task'
              : 'Switch filter to see other tasks'
          }
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={{ paddingTop: 4, paddingBottom: edges.tabs + 100 + syncBar }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TodoRow
              item={item}
              colors={colors}
              onToggle={async () => {
                await toggleTodo(item.id);
                Haptics.impactAsync(item.completed ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
              }}
              onEdit={() => openEdit(item)}
              onDelete={() => handleDelete(item.id)}
            />
          )}
        />
      )}

      <NewButton label="New task" bottom={edges.tabs + 20 + syncBar} onPress={openAdd} />

      <TodoModal
        visible={modalVisible}
        colors={colors}
        initial={editingTodo ?? undefined}
        onClose={() => { setModalVisible(false); setEditingTodo(null); }}
        onSave={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, borderRadius: 14 },
  searchInput: { flex: 1, fontSize: 16, minHeight: 46, fontFamily: 'Inter_400Regular' },
  filters: { paddingHorizontal: 16, paddingBottom: 8 },
  todoRow: { flexDirection: 'row', paddingLeft: 20 },
  checkbox: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.75, marginTop: 15, marginRight: 14, alignItems: 'center', justifyContent: 'center' },
  todoBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 14, paddingRight: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  todoText: { fontSize: 16, lineHeight: 23, letterSpacing: -0.2, fontFamily: 'Inter_500Medium' },
  todoMeta: { flexDirection: 'row', gap: 14 },
  metaText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  save: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  todoInput: { fontSize: 17, lineHeight: 24, padding: 14, minHeight: 88, borderRadius: 14, textAlignVertical: 'top', fontFamily: 'Inter_400Regular' },
  label: { fontSize: 16, marginBottom: -4, fontFamily: 'Inter_600SemiBold' },
});
