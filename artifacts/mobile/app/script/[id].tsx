import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  Alert,
  AppState,
  Platform,
  Linking,
} from 'react-native';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Button, IconButton, Row, STATUS_LABELS, STATUS_OPTIONS, Segmented, Sheet, StatusGlyph, useEdges } from '@/components/ui';
import { generateId, useData } from '@/context/DataContext';
import { useCms } from '@/context/CmsContext';
import { FolderPickerModal } from '@/components/folders/FolderModals';
import { DatePickerModal } from '@/components/DatePickerModal';
import { AIAssistant } from '@/components/AIAssistant';
import { countWords, durationLabel, readingType, spokenSeconds } from '@/services/reading';
import { dayKey, dueLabel, isPastDue, parseDay } from '@/utils/dates';
import { Script } from '@/types';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { getAllProviderMeta } from '@/services/ai/providers';
import { AIProviderKey } from '@/services/ai/types';
import { useAI } from '@/context/AIContext';

const AUTOSAVE_MS = 800;

type Form = Pick<Script, 'title' | 'notes' | 'reference' | 'status' | 'categoryIds' | 'goalId' | 'folderId' | 'deadline'>;
const EMPTY: Form = { title: '', notes: '', reference: '', status: 'not_started', categoryIds: [], goalId: undefined, folderId: undefined, deadline: null };
const FIELDS = Object.keys(EMPTY) as (keyof Form)[];
const formOf = (s: Script): Form => ({
  title: s.title, notes: s.notes, reference: s.reference, status: s.status, categoryIds: s.categoryIds, goalId: s.goalId, folderId: s.folderId, deadline: s.deadline,
});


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
        style={[styles.dropdownBtnCompact, { backgroundColor: colors.muted, borderColor: 'transparent' }]}
      >
        {activeMeta && <View style={[styles.providerDot, { backgroundColor: activeMeta.color }]} />}
        <Text style={[styles.dropdownValueCompact, { color: colors.foreground, fontFamily: 'Inter_500Medium' }]} numberOfLines={1}>
          {activeModelLabel || activeMeta?.displayName || 'Select provider'}
        </Text>
        <Feather name="chevron-down" size={14} color={colors.mutedForeground} />
      </Pressable>

      {open && (
        <Sheet title="AI provider" onClose={() => setOpen(false)}>
          <View>
            {configuredProviders.map((key, i) => {
              const meta = allMeta.find(m => m.key === key)!;
              const cfg = settings.providers[key];
              return (
                <Row
                  key={key} label={meta.models.find(m => m.id === cfg?.selectedModel)?.label ?? cfg?.selectedModel ?? meta.displayName} value={meta.displayName}
                  last={i === configuredProviders.length - 1} onPress={() => handleSelect(key)}
                  right={activeProvider === key ? <Feather name="check" size={18} color={colors.primary} /> : <View style={{ width: 18 }} />}
                />
              );
            })}
          </View>
        </Sheet>
      )}
    </>
  );
}


// ─── Main screen ─────────────────────────────────────────────────────────────
export default function ScriptEditorScreen() {
  const { id, prefillDate, folder } = useLocalSearchParams<{ id: string; prefillDate?: string; folder?: string }>();
  const colors = useColors();
  const edges = useEdges();
  const { hasAI } = useAI();
  const { scripts, folders, categories, goals, createScript, updateScript, deleteScript } = useData();

  // A new script has its id from the start, so saving twice in a row can't make two.
  const [scriptId] = useState(() => (id === 'new' ? generateId() : id));
  const existing = scripts.find(s => s.id === scriptId) ?? null;
  const isNew = !existing;

  const [form, setForm] = useState<Form>(() => ({
    ...EMPTY, ...(existing ? formOf(existing) : { deadline: prefillDate ? dayKey(parseDay(prefillDate)) : null, folderId: folder }),
  }));
  /** What is saved on the phone. */
  const [saved, setSaved] = useState<Form>(() => (existing ? formOf(existing) : EMPTY));
  const { title, notes, reference, status, categoryIds: selectedCats } = form;
  const deadline = form.deadline ? parseDay(form.deadline) : null;
  const set = (update: Partial<Form>) => setForm(f => ({ ...f, ...update }));

  // UI state
  const [notesBeforeAI, setNotesBeforeAI] = useState<string | null>(null);
  const [folderPickerVisible, setFolderPickerVisible] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [webHeight, setWebHeight] = useState(0);
  const [goalPickerVisible, setGoalPickerVisible] = useState(false);

  /** One sitting counts as writing once, however often it saves. */
  const counted = useRef(false);
  const deleted = useRef(false);
  const empty = !title.trim() && !notes.trim() && !reference.trim();
  const changed = FIELDS.filter(f => JSON.stringify(form[f] ?? null) !== JSON.stringify(saved[f] ?? null));
  const dirty = changed.length > 0 && !(isNew && empty);

  const save = async () => {
    if (!dirty || deleted.current) return;
    setSaved(form);
    const updates = Object.fromEntries(changed.map(f => [f, form[f]])) as Partial<Form>;
    if (updates.title !== undefined) {
      if (title.trim()) updates.title = title.trim();
      else delete updates.title; // a script never loses its title
    }
    if (existing) {
      const wrote = updates.title !== undefined || updates.notes !== undefined;
      const countWrite = wrote && !counted.current;
      if (wrote) counted.current = true;
      await updateScript(existing.id, updates, { countWrite });
    } else {
      // New, or deleted in the CMS while it was open here: the text is kept as a new script.
      counted.current = true;
      await createScript({ ...form, id: scriptId, title: title.trim() || 'Untitled Script' });
    }
  };

  // Saves on this phone shortly after typing stops, when leaving, and when the app goes to the background.
  const onSave = useEffectEvent(() => { void save(); });
  useEffect(() => {
    const t = setTimeout(onSave, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [form]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', phase => { if (phase !== 'active') onSave(); });
    return () => { sub.remove(); onSave(); };
  }, []);

  // A sync that finishes while this is open: take its version of every field that was not touched here.
  const onSynced = useEffectEvent(() => {
    if (!existing) return;
    const now = formOf(existing);
    const news = FIELDS.filter(f => JSON.stringify(now[f] ?? null) !== JSON.stringify(saved[f] ?? null) && !changed.includes(f));
    if (!news.length) return;
    const update = Object.fromEntries(news.map(f => [f, now[f]])) as Partial<Form>;
    setSaved(s => ({ ...s, ...update }));
    set(update);
  });
  const { lastSyncedAt } = useCms().account ?? {};
  // The reader, opened from here, can also mark the script as completed.
  useEffect(() => { onSynced(); }, [lastSyncedAt, existing?.status]);

  const handleDelete = () => {
    if (!existing) return;
    Alert.alert('Delete Script', 'Are you sure? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          deleted.current = true;
          await deleteScript(existing.id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          router.back();
        },
      },
    ]);
  };

  const toggleCategory = (catId: string) => {
    set({ categoryIds: selectedCats.includes(catId) ? selectedCats.filter(c => c !== catId) : [...selectedCats, catId] });
    Haptics.selectionAsync();
  };

  const currentFolder = folders.find(f => f.id === form.folderId);
  const currentGoal = goals.find(g => g.id === form.goalId);
  const words = countWords(notes);
  const overdue = !!form.deadline && status !== 'completed' && isPastDue(form.deadline);

  const read = async () => {
    await save();
    router.push(`/read/${scriptId}?from=editor`);
  };
  const openLink = () => {
    const link = reference.trim();
    void Linking.openURL(/^https?:\/\//.test(link) ? link : `https://${link}`).catch(() => {});
  };

  const toolbar = (
    <View style={[styles.toolbar, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: 6 }]}>
      <Pressable onPress={() => { Haptics.selectionAsync(); setAiOpen(true); }} accessibilityRole="button" style={({ pressed }) => [styles.tool, { backgroundColor: colors.card, opacity: pressed ? 0.6 : 1 }]}>
        <Feather name="zap" size={16} color={colors.primary} />
        <Text style={[styles.toolText, { color: colors.foreground }]}>Ask AI</Text>
      </Pressable>
      {notesBeforeAI !== null && (
        <Pressable onPress={() => { set({ notes: notesBeforeAI }); setNotesBeforeAI(null); }} accessibilityRole="button" style={({ pressed }) => [styles.tool, { backgroundColor: colors.card, opacity: pressed ? 0.6 : 1 }]}>
          <Feather name="corner-up-left" size={16} color={colors.primary} />
          <Text style={[styles.toolText, { color: colors.foreground }]}>Undo AI change</Text>
        </Pressable>
      )}
      <View style={{ flex: 1 }} />
      {words > 0 && (
        <View style={styles.count}>
          <Text style={[styles.countMain, { color: colors.foreground }]}>{durationLabel(spokenSeconds(notes))}</Text>
          <Text style={[styles.countSub, { color: colors.mutedForeground }]}>{words} {words === 1 ? 'word' : 'words'}</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.header, { paddingTop: edges.top + 6 }]}>
        <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} />
        <Text accessibilityLiveRegion="polite" style={[styles.saved, { color: colors.mutedForeground }]}>{dirty ? 'Saving…' : isNew ? '' : 'Saved on this phone'}</Text>
        <IconButton icon="book-open" label="Read" disabled={!notes.trim()} onPress={() => void read()} />
        <IconButton icon="sliders" label="Details" onPress={() => setDetailsOpen(true)} />
      </View>

      <KeyboardAwareScrollViewCompat style={{ flex: 1 }} bottomOffset={90} showsVerticalScrollIndicator={false} contentContainerStyle={styles.page}>
        <TextInput
          style={[readingType(title, 28, { bold: true }), styles.title, { color: colors.foreground }]}
          value={title}
          onChangeText={v => set({ title: v.replace(/\n/g, ' ') })}
          maxLength={200}
          autoFocus={id === 'new'}
          placeholder="Title"
          placeholderTextColor={colors.notStarted}
          accessibilityLabel="Script title"
          multiline
          scrollEnabled={false}
        />
        <Pressable onPress={() => { Haptics.selectionAsync(); setDetailsOpen(true); }} accessibilityRole="button" accessibilityLabel="Details" style={({ pressed }) => [styles.facts, { opacity: pressed ? 0.5 : 1 }]}>
          <StatusGlyph status={status} size={17} />
          <Text style={[styles.fact, { color: colors.mutedForeground }]}>{STATUS_LABELS[status]}</Text>
          {form.deadline && <Text style={[styles.fact, { color: overdue ? colors.destructive : colors.primary }]}>{status === 'completed' ? formatDay(form.deadline) : dueLabel(form.deadline)}</Text>}
          {currentFolder && <View style={styles.factGroup}><Feather name="folder" size={14} color={currentFolder.color} /><Text numberOfLines={1} style={[styles.fact, { color: colors.mutedForeground }]}>{currentFolder.name}</Text></View>}
        </Pressable>
        <TextInput
          style={[readingType(notes, 18), styles.notes, { color: colors.foreground }, Platform.OS === 'web' && { height: Math.max(420, webHeight) }]}
          value={notes}
          onChangeText={v => { set({ notes: v }); setNotesBeforeAI(null); }}
          onContentSizeChange={Platform.OS === 'web' ? e => setWebHeight(e.nativeEvent.contentSize.height) : undefined}
          placeholder="Start with the first line you will say."
          placeholderTextColor={colors.notStarted}
          accessibilityLabel="Script"
          multiline
          scrollEnabled={false}
          textAlignVertical="top"
        />
      </KeyboardAwareScrollViewCompat>

      {Platform.OS === 'web' ? toolbar : <KeyboardStickyView offset={{ closed: 0, opened: edges.bottom }}>{toolbar}</KeyboardStickyView>}
      <View style={{ height: edges.bottom }} />

      {aiOpen && (
        <Sheet title="Ask AI" onClose={() => setAiOpen(false)} action={<ProviderDropdown />}>
          <AIAssistant
            scriptContent={notes}
            onAccept={result => {
              setNotesBeforeAI(notes);
              set({ notes: result });
              setAiOpen(false);
            }}
          />
          {!hasAI && <Button label="Set up AI" onPress={() => { setAiOpen(false); router.push('/(tabs)/settings?open=ai_providers'); }} />}
        </Sheet>
      )}

      {detailsOpen && (
        <Sheet title="Details" onClose={() => setDetailsOpen(false)} action={<Pressable onPress={() => setDetailsOpen(false)} accessibilityRole="button" hitSlop={12}><Text style={[styles.doneText, { color: colors.primary }]}>Done</Text></Pressable>}>
          <Segmented on="card" options={STATUS_OPTIONS} value={status} onChange={v => set({ status: v })} />
          <View>
            <Row
              icon="calendar" label="Deadline" value={form.deadline ? formatDay(form.deadline) : 'None'} valueColor={overdue ? colors.destructive : undefined}
              onPress={() => setDatePickerVisible(true)}
              right={form.deadline ? <Clear label="Remove the deadline" onPress={() => set({ deadline: null })} /> : undefined}
            />
            <Row icon="folder" iconColor={currentFolder?.color} label="Folder" value={currentFolder?.name ?? 'None'} onPress={() => setFolderPickerVisible(true)} />
            <Row
              icon="target" label="Goal" value={currentGoal?.title ?? 'None'} onPress={() => setGoalPickerVisible(!goalPickerVisible)}
              right={currentGoal ? <Clear label="Unlink the goal" onPress={() => set({ goalId: undefined })} /> : undefined}
              last={goalPickerVisible}
            />
            {goalPickerVisible && (
              <View style={[styles.choices, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                {goals.length === 0 && <Text style={[styles.fact, { color: colors.mutedForeground }]}>No goals yet. Add one in the Goals tab.</Text>}
                {goals.map(g => <Choice key={g.id} label={g.title} color={colors.primary} active={g.id === form.goalId} onPress={() => { set({ goalId: g.id }); setGoalPickerVisible(false); }} />)}
              </View>
            )}
          </View>

          <Text style={[styles.label, { color: colors.foreground }]}>Categories</Text>
          <View style={styles.choices}>
            {categories.length === 0 && <Text style={[styles.fact, { color: colors.mutedForeground }]}>No categories yet. Add them in Settings.</Text>}
            {categories.map(c => <Choice key={c.id} label={c.name} color={c.color} active={selectedCats.includes(c.id)} onPress={() => toggleCategory(c.id)} />)}
          </View>

          <Text style={[styles.label, { color: colors.foreground }]}>Reference</Text>
          <View style={[styles.reference, { backgroundColor: colors.background }]}>
            <TextInput
              style={[styles.referenceInput, { color: colors.foreground }]}
              value={reference}
              onChangeText={v => set({ reference: v })}
              maxLength={2000}
              autoCapitalize="none"
              placeholder="Link or source"
              placeholderTextColor={colors.notStarted}
              accessibilityLabel="Reference"
            />
            {!!reference.trim() && <IconButton icon="external-link" label="Open the link" color={colors.primary} onPress={openLink} />}
          </View>
          {!isNew && <Button kind="danger" icon="trash-2" label="Delete script" onPress={handleDelete} />}

          <DatePickerModal
            visible={datePickerVisible}
            date={deadline}
            blockPastDates={true}
            onConfirm={d => { set({ deadline: dayKey(d) }); setDatePickerVisible(false); }}
            onClose={() => setDatePickerVisible(false)}
          />
          {folderPickerVisible && (
            <FolderPickerModal
              current={form.folderId ?? null}
              onPick={folderId => set({ folderId: folderId ?? undefined })}
              onClose={() => setFolderPickerVisible(false)}
            />
          )}
        </Sheet>
      )}
    </View>
  );
}

const formatDay = (day: string) => parseDay(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function Clear({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useColors();
  return <Pressable onPress={onPress} hitSlop={14} accessibilityRole="button" accessibilityLabel={label}><Feather name="x-circle" size={18} color={colors.notStarted} /></Pressable>;
}

function Choice({ label, color, active, onPress }: { label: string; color: string; active: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} accessibilityRole="checkbox" accessibilityState={{ checked: active }} style={[styles.choice, { backgroundColor: active ? colors.foreground : colors.muted }]}>
      <View style={[styles.providerDot, { backgroundColor: color }]} />
      <Text numberOfLines={1} style={[styles.toolText, { flexShrink: 1, color: active ? colors.background : colors.foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dropdownBtnCompact: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 14, borderRadius: 18, gap: 7 },
  dropdownValueCompact: { fontSize: 13, maxWidth: 150 },
  providerDot: { width: 8, height: 8, borderRadius: 4 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 4 },
  saved: { flex: 1, fontSize: 13, fontFamily: 'Inter_400Regular' },
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 60, flexGrow: 1 },
  title: { padding: 0, minHeight: 40 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, minHeight: 44, marginTop: 8, marginBottom: 12 },
  factGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 180 },
  fact: { fontSize: 14, flexShrink: 1, fontFamily: 'Inter_500Medium' },
  notes: { padding: 0, minHeight: 320, flexGrow: 1 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22 },
  toolText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  count: { alignItems: 'flex-end' },
  countMain: { fontSize: 14, fontFamily: 'Inter_600SemiBold', fontVariant: ['tabular-nums'] },
  countSub: { fontSize: 12, fontFamily: 'Inter_400Regular', fontVariant: ['tabular-nums'] },
  doneText: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  label: { fontSize: 16, marginTop: 4, marginBottom: -4, fontFamily: 'Inter_600SemiBold' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, maxWidth: '100%', paddingHorizontal: 14, borderRadius: 20 },
  reference: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, minHeight: 50, paddingLeft: 14 },
  referenceInput: { flex: 1, fontSize: 16, minHeight: 50, fontFamily: 'Inter_400Regular' },
});
