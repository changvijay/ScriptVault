import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Pressable,
  Alert,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { DailyAIIdeaCard } from '@/components/DailyAIIdeaCard';
import { useColors } from '@/hooks/useColors';
import { Button, IconButton, NewButton, ScreenHeader, Sheet, useEdges, type IconName } from '@/components/ui';
import { useData } from '@/context/DataContext';
import { ScriptCard } from '@/components/ScriptCard';
import { FilterChip } from '@/components/FilterChip';
import { EmptyState } from '@/components/EmptyState';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Folder, ScriptStatus } from '@/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCms } from '@/context/CmsContext';
import { useSyncBarInset } from '@/components/cms/SyncBar';
import { FolderEditModal, FolderPickerModal } from '@/components/folders/FolderModals';
import { isArchived, isSleeping } from '@/services/store/model';

type Filter = 'all' | ScriptStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'not_started', label: 'Not started' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
];

const COLUMNS: { status: ScriptStatus; label: string }[] = [
  { status: 'not_started', label: 'Not started' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'completed', label: 'Completed' },
];

const VIEW_KEY = '@scriptvault/library-view';

/** `home` is every script outside a folder. */
type Place = 'all' | 'home' | 'archived' | { folder: string };

// ── Spacing scale — replaces the scattered "magic numbers" (172, 67, 34…)
// from the original file with a single consistent rhythm. ──
const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export default function ScriptsScreen() {
  const colors = useColors();
  const edges = useEdges();
  const { scripts, folders, categories, updateScript, deleteScripts, moveScripts } = useData();
  const { sleeping, syncing, loadOlder } = useCms();
  const syncBar = useSyncBarInset();
  const { width } = useWindowDimensions();
  const [chosen, setPlace] = useState<Place>('all');
  const [board, setBoard] = useState(false);
  const [showOlder, setShowOlder] = useState(false);
  const [moving, setMoving] = useState(false);
  const [folderForm, setFolderForm] = useState<{ folder?: Folder } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY).then(v => setBoard(v === 'board'), () => {});
  }, []);
  const toggleBoard = () => {
    Haptics.selectionAsync();
    AsyncStorage.setItem(VIEW_KEY, board ? 'list' : 'board').catch(() => {});
    setBoard(!board);
  };
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);


  const searching = search.trim().length > 0;
  // The open folder may be deleted, here or in the CMS.
  const folder = typeof chosen === 'object' ? folders.find(f => f.id === chosen.folder) : undefined;
  const place: Place = typeof chosen === 'object' && !folder ? 'all' : chosen;
  const archived = place === 'archived' && !searching;
  const showBoard = board && !archived && !searching;
  const folderId = folder?.id;

  const filtered = useMemo(() => {
    let result = scripts.filter(s => !s.categoryIds.includes('All'));
    if (searching) {
      // Search looks everywhere: every folder, archived and older scripts.
      if (filter !== 'all') result = result.filter(s => s.status === filter);
    } else if (archived) {
      result = result.filter(s => isArchived(s) && (showOlder || !isSleeping(s)));
    } else {
      // A folder that was deleted on the way here must not hide its scripts.
      const known = new Set(folders.map(f => f.id));
      result = result.filter(s => !isArchived(s) && (place === 'all' ? true : folderId ? s.folderId === folderId : !s.folderId || !known.has(s.folderId)));
      if (!showBoard) result = result.filter(s => (filter === 'all' ? s.status !== 'completed' : s.status === filter));
    }
    if (selectedCategory) result = result.filter(s => s.categoryIds.includes(selectedCategory));
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        s =>
          s.title.toLowerCase().includes(q) ||
          s.notes.toLowerCase().includes(q) ||
          s.reference.toLowerCase().includes(q),
      );
    }
    return [...result].sort(
      (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime(),
    );
  }, [scripts, folders, filter, search, searching, archived, showOlder, showBoard, place, folderId, selectedCategory]);

  const archivedCount = useMemo(() => scripts.filter(s => isArchived(s) && !isSleeping(s)).length, [scripts]);
  const hiddenOlder = showOlder ? sleeping.missing : sleeping.total;

  const handleLoadOlder = async () => {
    setShowOlder(true);
    // Those already on this phone are shown first; the next tap asks the CMS.
    if (!showOlder && sleeping.total > sleeping.missing) return;
    try {
      await loadOlder();
    } catch (e: any) {
      Alert.alert('Couldn’t load older scripts', e.message ?? 'Please try again.');
    }
  };

  const activeFilterCount = (filter !== 'all' ? 1 : 0) + (selectedCategory ? 1 : 0);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (next.size === 0) setSelectionMode(false);
      return next;
    });
  }, []);

  const enterSelectionMode = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectionMode(true);
    setSelectedIds(new Set([id]));
  }, []);

  const cancelSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  // Everything in the list as it is filtered now; the count shows how many that is.
  const selectAll = useCallback(() => {
    setSelectedIds(new Set(filtered.map(s => s.id)));
  }, [filtered]);

  const handleBulkDelete = useCallback(() => {
    const count = selectedIds.size;
    if (count === 0) return;

    Alert.alert(
      `Delete ${count} script${count > 1 ? 's' : ''}?`,
      'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteScripts(Array.from(selectedIds));
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              cancelSelection();
            } catch (e: any) {
              Alert.alert('Couldn\u2019t delete scripts', e.message ?? 'Please try again.');
            }
          },
        },
      ],
    );
  }, [selectedIds, deleteScripts, cancelSelection]);

  const renderItem = useCallback(
    ({ item }: { item: typeof scripts[0] }) => (
      <ScriptCard
        script={item}
        categories={categories}
        folder={searching || archived || place === 'all' ? folders.find(f => f.id === item.folderId) : undefined}
        onPress={() => router.push(`/script/${item.id}`)}
        onStatusChange={(status) => updateScript(item.id, { status })}
        selectionMode={selectionMode}
        selected={selectedIds.has(item.id)}
        onSelect={() => toggleSelect(item.id)}
        onLongPress={() => {
          if (!selectionMode) enterSelectionMode(item.id);
          else toggleSelect(item.id);
        }}
      />
    ),
    [categories, folders, searching, archived, place, updateScript, selectionMode, selectedIds, toggleSelect, enterSelectionMode],
  );

  const listHeader = <View style={{ marginHorizontal: SPACE.lg, paddingVertical: SPACE.sm }}><DailyAIIdeaCard /></View>;
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Header — normal or selection mode ── */}
      {selectionMode ? (
        <View style={[styles.selectionBar, { paddingTop: edges.top + SPACE.md }]}>
          <IconButton icon="x" label="Cancel selection" onPress={cancelSelection} />
          <Text style={[styles.selBarCount, { color: colors.foreground }]}>{selectedIds.size} selected</Text>
          <IconButton icon="check-square" label="Select all scripts" onPress={selectAll} />
          <IconButton icon="folder" label={`Move ${selectedIds.size} selected scripts to a folder`} onPress={() => setMoving(true)} />
          <IconButton icon="trash-2" label={`Delete ${selectedIds.size} selected scripts`} color={colors.destructive} onPress={handleBulkDelete} />
        </View>
      ) : (
        <>
          <ScreenHeader title="Scripts">
            <IconButton icon={board ? 'list' : 'columns'} label={board ? 'Show as a list' : 'Show as a board'} onPress={toggleBoard} />
            <IconButton icon="filter" label={activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Filters'} active={activeFilterCount > 0} badge={activeFilterCount} onPress={() => setFilterSheetOpen(true)} />
            <IconButton icon="settings" label="Settings" onPress={() => router.push('/(tabs)/settings')} />
          </ScreenHeader>
          <View style={[styles.searchWrap, { backgroundColor: colors.card }]}>
            <Feather name="search" size={17} color={colors.mutedForeground} />
            <TextInput
              style={[styles.searchInput, { color: colors.foreground }]}
              placeholder={`Search ${scripts.length + sleeping.missing || ''} scripts`.replace('  ', ' ')}
              placeholderTextColor={colors.mutedForeground}
              value={search}
              onChangeText={setSearch}
              accessibilityLabel="Search scripts"
              returnKeyType="search"
            />
            {search.length > 0 && <Pressable onPress={() => setSearch('')} hitSlop={14} accessibilityRole="button" accessibilityLabel="Clear search"><Feather name="x-circle" size={17} color={colors.mutedForeground} /></Pressable>}
          </View>
        </>
      )}

      {/* ── Folders ── */}
      {!selectionMode && !searching && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.places} contentContainerStyle={styles.placesContent}>
          <PlaceChip icon="layers" label="All" active={place === 'all'} onPress={() => setPlace('all')} />
          {folders.map(f => (
            <PlaceChip
              key={f.id}
              icon="folder"
              color={f.color}
              label={f.name}
              active={folderId === f.id}
              // A second tap on the open folder edits it.
              onPress={() => (folderId === f.id ? setFolderForm({ folder: f }) : setPlace({ folder: f.id }))}
              onLongPress={() => setFolderForm({ folder: f })}
              editable={folderId === f.id}
            />
          ))}
          {folders.length > 0 && <PlaceChip icon="inbox" label="No folder" active={place === 'home'} onPress={() => setPlace('home')} />}
          <PlaceChip icon="plus" label="Folder" active={false} onPress={() => setFolderForm({})} />
          {(archivedCount > 0 || sleeping.total > 0) && (
            <PlaceChip icon="archive" label="Archived" active={place === 'archived'} onPress={() => setPlace('archived')} />
          )}
        </ScrollView>
      )}

      {folderForm && (
        <FolderEditModal
          folder={folderForm.folder}
          onClose={() => setFolderForm(null)}
          onCreated={f => setPlace({ folder: f.id })}
          onDeleted={() => setPlace('all')}
        />
      )}
      {moving && (
        <FolderPickerModal
          onClose={() => setMoving(false)}
          onPick={id => { void moveScripts(Array.from(selectedIds), id ?? undefined); cancelSelection(); }}
        />
      )}

      {filterSheetOpen && (
        <Sheet
          title="Filters" onClose={() => setFilterSheetOpen(false)}
          action={activeFilterCount > 0 && <Pressable onPress={() => { setFilter('all'); setSelectedCategory(null); }} accessibilityRole="button" hitSlop={12}><Text style={[styles.clearText, { color: colors.primary }]}>Clear all</Text></Pressable>}
        >
          <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Status</Text>
          <View style={styles.sheetChipRow}>
            {FILTERS.map(f => <FilterChip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />)}
          </View>
          {categories.length > 0 && (
            <>
              <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Category</Text>
              <View style={styles.sheetChipRow}>
                {categories.map(c => <FilterChip key={c.id} label={c.name} active={selectedCategory === c.id} onPress={() => setSelectedCategory(selectedCategory === c.id ? null : c.id)} color={c.color} />)}
              </View>
            </>
          )}
          <Button label="Show scripts" onPress={() => setFilterSheetOpen(false)} />
        </Sheet>
      )}

      {/* ── Board: one column per status, swiped sideways ── */}
      {showBoard ? (
        <ScrollView horizontal snapToInterval={Math.min(width - 40, 380)} decelerationRate="fast" showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
          {COLUMNS.map(col => {
            const items = filtered.filter(s => s.status === col.status);
            return (
              <View key={col.status} style={{ width: Math.min(width - 40, 380) }}>
                <Text style={[styles.columnTitle, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}>
                  {col.label} <Text style={{ color: colors.mutedForeground }}>{items.length}</Text>
                </Text>
                <FlatList
                  data={items}
                  keyExtractor={s => s.id}
                  renderItem={renderItem}
                  extraData={selectedIds}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: edges.tabs + 100 + syncBar }}
                  ListEmptyComponent={<Text style={[styles.columnEmpty, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>Nothing here</Text>}
                />
              </View>
            );
          })}
        </ScrollView>
      ) : (
      /* ── List ── */
      <FlatList
        data={filtered}
        keyExtractor={s => s.id}
        renderItem={renderItem}
        extraData={selectedIds}
        ListHeaderComponent={place === 'all' && !searching ? listHeader : undefined}
        contentContainerStyle={[styles.listContent, { paddingBottom: edges.tabs + 100 + syncBar }]}
        ListFooterComponent={<>
          {archived && hiddenOlder > 0 && (
            <View style={styles.older}>
              <Text style={[styles.olderText, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
                {hiddenOlder} older {hiddenOlder === 1 ? 'script' : 'scripts'}, completed over a month ago
              </Text>
              <Pressable
                onPress={() => void handleLoadOlder()}
                disabled={syncing}
                accessibilityRole="button"
                style={({ pressed }) => [styles.olderBtn, { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 }]}
              >
                {syncing ? <ActivityIndicator size="small" color={colors.primary} /> : (
                  <Text style={[styles.pillBtnText, { color: colors.primary, fontFamily: 'Inter_600SemiBold' }]}>Load older scripts</Text>
                )}
              </Pressable>
            </View>
          )}
        </>}
        ListEmptyComponent={
          <EmptyState
            icon={searching ? 'search' : archived ? 'archive' : folder ? 'folder' : 'file-text'}
            title={searching ? 'No matches found' : archived ? 'Nothing archived recently' : folder ? 'Nothing to do in this folder' : 'No scripts yet'}
            subtitle={
              search
                ? 'Try a different keyword, or clear your search.'
                : archived
                  ? 'Scripts move here a week after you complete them.'
                  : folder
                    ? 'Tap + to write one here. Completed scripts are under Filters.'
                    : 'Tap + to draft your first script.'
            }
          />
        }
        showsVerticalScrollIndicator={false}
      />
      )}

      {!selectionMode && <NewButton icon="edit-3" label="New script" bottom={edges.tabs + 20 + syncBar} onPress={() => router.push(folderId ? `/script/new?folder=${folderId}` : '/script/new')} />}
    </View>
  );
}

function PlaceChip({ icon, label, active, color, editable, onPress, onLongPress }: {
  icon: IconName; label: string; active: boolean; color?: string; editable?: boolean; onPress: () => void; onLongPress?: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={editable ? `Edit folder ${label}` : label}
      style={[styles.place, { backgroundColor: active ? colors.foreground : colors.card }]}
    >
      <Feather name={icon} size={14} color={color ?? (active ? colors.background : colors.mutedForeground)} />
      <Text numberOfLines={1} style={[styles.placeText, { color: active ? colors.background : colors.foreground }]}>{label}</Text>
      {editable && <Feather name="edit-2" size={13} color={colors.background} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  selectionBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: SPACE.md },
  selBarCount: { flex: 1, fontSize: 18, fontFamily: 'Inter_600SemiBold' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, marginHorizontal: SPACE.lg, marginBottom: SPACE.md, paddingHorizontal: 14, borderRadius: 14 },
  searchInput: { flex: 1, fontSize: 16, minHeight: 46, fontFamily: 'Inter_400Regular' },
  places: { flexGrow: 0, flexShrink: 0 },
  placesContent: { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.sm, gap: SPACE.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, maxWidth: 190, paddingHorizontal: 15, borderRadius: 20 },
  placeText: { fontSize: 14, flexShrink: 1, fontFamily: 'Inter_500Medium' },
  sectionLabel: { fontSize: 16, marginBottom: -4, fontFamily: 'Inter_600SemiBold' },
  sheetChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  clearText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  columnTitle: { fontSize: 17, letterSpacing: -0.3, paddingHorizontal: 20, paddingTop: SPACE.md, paddingBottom: SPACE.xs },
  columnEmpty: { fontSize: 15, paddingHorizontal: 20, paddingVertical: SPACE.lg },
  listContent: { paddingTop: SPACE.xs },
  older: { alignItems: 'center', gap: SPACE.md, padding: SPACE.xl },
  olderText: { fontSize: 14, textAlign: 'center' },
  olderBtn: { minHeight: 48, minWidth: 190, paddingHorizontal: SPACE.xl, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pillBtnText: { fontSize: 15 },
});
