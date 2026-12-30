import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  Alert,
  BackHandler,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useAI } from '@/context/AIContext';
import { Button, IconButton, Row, useEdges } from '@/components/ui';
import { useData } from '@/context/DataContext';
import { useCms } from '@/context/CmsContext';
import { signOut as forgetCmsLogin } from '@/services/cms/client';
import { PALETTE } from '@/constants/palette';
import { CmsAccountWorkspace } from '@/components/cms/CmsAccountWorkspace';
import { CmsPromoCard } from '@/components/cms/CmsPromoCard';
import { useSyncBarInset } from '@/components/cms/SyncBar';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

import { Category } from '@/types';
import { AIProvidersSettings } from '@/components/AIProvidersSettings';
import { ContentNichesSettings } from '@/components/ContentNichesSettings';
import { exportToExcel, validateExcelFile, generateSampleExcel } from '@/services/excelService';

import { ImportExportWorkspace } from '@/components/settings/ImportExportWorkspace';
import { CategoriesWorkspace } from '@/components/settings/CategoriesWorkspace';
import { AboutWorkspace } from '@/components/settings/AboutWorkspace';
import { DarkModeDropdown } from '@/components/DarkModeDropdown';

export type WorkspaceTab = 'menu' | 'appearance' | 'import_export' | 'categories' | 'ai_providers' | 'ai_niches' | 'about' | 'feedback' | 'cms';

const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdH7f8Qt_fRipwKZP5B7W0Ft-T4-Fug6G-dx7eZjVUn6BNwUg/viewform?usp=publish-editor';

interface WorkspaceMenuItem {
  id: WorkspaceTab;
  title: string;
  subtitle: string;
  icon: keyof typeof Feather.glyphMap;
  isExternalLink?: boolean;
}

const WORKSPACE_ITEMS: WorkspaceMenuItem[] = [
  {
    id: 'cms',
    title: 'CMS account',
    subtitle: 'Sync with CMS Analytics Studio.',
    icon: 'refresh-cw',
  },
  {
    id: 'appearance',
    title: 'Appearance',
    subtitle: 'Dark mode, light mode, & system theme.',
    icon: 'moon',
  },
  {
    id: 'import_export',
    title: 'Import and export',
    subtitle: 'Manage your data backups & template.',
    icon: 'repeat',
  },
  {
    id: 'categories',
    title: 'Categories',
    subtitle: 'Organize your workspace.',
    icon: 'grid',
  },
  {
    id: 'ai_providers',
    title: 'AI providers',
    subtitle: 'Configure external models.',
    icon: 'cpu',
  },
  {
    id: 'ai_niches',
    title: 'AI niches',
    subtitle: 'Specialized generation scopes.',
    icon: 'compass',
  },
  {
    id: 'feedback',
    title: 'Send feedback',
    subtitle: 'Share ideas or report issues.',
    icon: 'message-square',
    isExternalLink: true,
  },
  {
    id: 'about',
    title: 'About',
    subtitle: 'App overview, privacy, & danger zone.',
    icon: 'info',
  },
];

const LIGHT_SWATCHES = new Set(['#F59E0B', '#84CC16']);

export default function SettingsScreen() {
  const colors = useColors();
  const edges = useEdges();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const { folders, categories, scripts, goals, todos, createCategory, updateCategory, deleteCategory, importData, exportData, resetData } = useData();
  const { account, sleeping, syncing } = useCms();
  const { hasAI } = useAI();
  const syncBar = useSyncBarInset();
  const { open } = useLocalSearchParams<{ open?: string }>();

  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceTab>(isDesktop ? 'import_export' : 'menu');
  const [searchQuery, setSearchQuery] = useState('');

  // "Sign in" on the sync bar and "Set up AI" open their page directly.
  useFocusEffect(useCallback(() => {
    if (open !== 'cms' && open !== 'ai_providers') return;
    setActiveWorkspace(open);
    router.setParams({ open: undefined });
  }, [open]));
  // Next time, the gear opens the list again.
  useFocusEffect(useCallback(() => () => { if (!isDesktop) setActiveWorkspace('menu'); }, [isDesktop]));

  const atMenu = isDesktop || activeWorkspace === 'menu';
  // Android's back gesture first returns to the settings list.
  useFocusEffect(useCallback(() => {
    if (atMenu || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setActiveWorkspace('menu'); return true; });
    return () => sub.remove();
  }, [atMenu]));

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const busy = exporting || importing || downloadingTemplate;

  const [modalVisible, setModalVisible] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState(PALETTE[0]);
  const [nameTouched, setNameTouched] = useState(false);


  const handleOpenFeedback = async () => {
    try {
      if (Platform.OS === 'web') {
        window.open(FEEDBACK_URL, '_blank');
      } else {
        await WebBrowser.openBrowserAsync(FEEDBACK_URL);
      }
    } catch (_) {
      Linking.openURL(FEEDBACK_URL);
    }
  };

  // Filter workspace items by search query
  const filteredWorkspaceItems = useMemo(() => {
    if (!searchQuery.trim()) return WORKSPACE_ITEMS;
    const q = searchQuery.toLowerCase();
    return WORKSPACE_ITEMS.filter(
      item => item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const sortedCategories = useMemo(() => {
    return categories
      .map(cat => ({
        cat,
        count: scripts.filter(s => s.categoryIds.includes(cat.id)).length,
      }))
      .sort((a, b) => a.cat.name.localeCompare(b.cat.name));
  }, [categories, scripts]);

  const trimmedName = catName.trim();
  const isDuplicateName =
    trimmedName.length > 0 &&
    categories.some(
      c => c.id !== editCat?.id && c.name.toLowerCase() === trimmedName.toLowerCase(),
    );
  const canSave = trimmedName.length > 0 && !isDuplicateName;

  const openCreate = () => {
    setEditCat(null);
    setCatName('');
    setCatColor(PALETTE[0]);
    setNameTouched(false);
    setModalVisible(true);
    Haptics.selectionAsync();
  };

  const openEdit = (cat: Category) => {
    setEditCat(cat);
    setCatName(cat.name);
    setCatColor(cat.color);
    setNameTouched(false);
    setModalVisible(true);
    Haptics.selectionAsync();
  };

  const handleSave = async () => {
    if (!canSave) {
      setNameTouched(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (editCat) {
      await updateCategory(editCat.id, trimmedName, catColor);
    } else {
      await createCategory(trimmedName, catColor);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setModalVisible(false);
  };

  const handleDelete = () => {
    if (!editCat) return;
    handleDeleteCat(editCat);
    setModalVisible(false);
  };

  const handleDeleteCat = (cat: Category) => {
    const affected = scripts.filter(s => s.categoryIds.includes(cat.id)).length;
    const impactLine = affected > 0
      ? `It will be removed from ${affected} script${affected !== 1 ? 's' : ''}. This can't be undone.`
      : `This can't be undone.`;
    Alert.alert(
      'Delete category?',
      `"${cat.name}" will be permanently deleted. ${impactLine}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(cat.id);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          },
        },
      ],
    );
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const fileUri = await generateSampleExcel({ folders, categories, goals });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Download Sample Template',
        });
      } else {
        Alert.alert('Sharing unavailable', 'This device can’t share files. Try again from a supported device.');
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Couldn’t create template', e.message ?? 'Something went wrong. Please try again.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleExport = async () => {
    if (scripts.length === 0 && categories.length === 0 && goals.length === 0 && todos.length === 0) {
      Alert.alert('Nothing to export yet', 'Add some scripts, goals, or categories first.');
      return;
    }
    setExporting(true);
    try {
      const data = exportData();
      const fileUri = await exportToExcel(data);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Export ScriptVault Data',
        });
      } else {
        Alert.alert('Sharing unavailable', 'This device can’t share files. Try again from a supported device.');
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (sleeping.missing) Alert.alert('Older scripts not included', `${sleeping.missing} older completed scripts are only in CMS. Load them from Scripts, Archived, then export again to include them.`);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Export failed', e.message ?? 'Something went wrong. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        setImporting(false);
        return;
      }

      const fileUri = result.assets[0].uri;
      const validation = await validateExcelFile(fileUri, scripts, categories, goals, folders);

      if (!validation.valid) {
        const errorList = validation.errors.slice(0, 10).join('\n');
        const more = validation.errors.length > 10 ? `\n...and ${validation.errors.length - 10} more errors` : '';
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(
          `Found ${validation.errors.length} issue${validation.errors.length !== 1 ? 's' : ''}`,
          `Fix these in your file and try again:\n\n${errorList}${more}`,
        );
        setImporting(false);
        return;
      }

      const { count, warnings } = validation;
      const summary = `${count} script${count !== 1 ? 's' : ''}`;

      const warningText = warnings.length > 0
        ? `\n\nHeads up:\n${warnings.slice(0, 5).join('\n')}${warnings.length > 5 ? `\n...and ${warnings.length - 5} more` : ''}`
        : '';

      Alert.alert(
        `Import ${summary}?`,
        `These will be added alongside your existing data — nothing gets overwritten.${warningText}`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => setImporting(false) },
          {
            text: 'Import',
            onPress: async () => {
              try {
                await importData(validation.data);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert('Imported', `${summary} added to your library.`);
              } catch (e: any) {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                Alert.alert('Import failed', e.message ?? 'Something went wrong. Please try again.');
              } finally {
                setImporting(false);
              }
            },
          },
        ],
      );
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Import failed', e.message ?? 'Couldn’t read that file. Make sure it’s a .xlsx file.');
      setImporting(false);
    }
  };

  const handleResetApp = async () => {
    if (syncing) { Alert.alert('Sync running', 'Wait for the sync to finish, then try again.'); return; }
    try {
      if (account) await forgetCmsLogin();
      await resetData();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('App Reset Complete', `Everything on this phone has been erased.${account ? ' Your scripts in CMS are still there.' : ''} Close and reopen the app to start fresh.`);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Reset Failed', e?.message ?? 'Could not clear local storage.');
    }
  };

  const selectWorkspace = (tab: WorkspaceTab) => {
    if (tab === 'feedback') {
      handleOpenFeedback();
      return;
    }
    setActiveWorkspace(tab);
    Haptics.selectionAsync();
  };

  // Title for mobile header when navigating sub-workspaces
  const currentHeaderTitle = useMemo(() => {
    if (isDesktop || activeWorkspace === 'menu') return 'Settings';
    const item = WORKSPACE_ITEMS.find(i => i.id === activeWorkspace);
    return item ? item.title : 'Settings';
  }, [activeWorkspace, isDesktop]);

  // Helper to render workspace detail content
  const renderWorkspaceDetail = () => {
    switch (activeWorkspace) {
      case 'cms':
        return (
          <View style={styles.workspaceSection}>
            <CmsAccountWorkspace />
          </View>
        );

      case 'appearance':
        return (
          <View style={styles.workspaceSection}>
            <DarkModeDropdown variant="card" />
          </View>
        );

      case 'import_export':
        return (
          <View style={styles.workspaceSection}>
            <ImportExportWorkspace
              onExport={handleExport}
              onImport={handleImport}
              onDownloadTemplate={handleDownloadTemplate}
              exporting={exporting}
              importing={importing}
              downloadingTemplate={downloadingTemplate}
              busy={busy}
            />
          </View>
        );

      case 'categories':
        return (
          <View style={styles.workspaceSection}>
            <CategoriesWorkspace
              sortedCategories={sortedCategories}
              onOpenCreate={openCreate}
              onOpenEdit={openEdit}
              onDeleteCat={handleDeleteCat}
            />
          </View>
        );

      case 'ai_providers':
        return (
          <View style={styles.workspaceSection}>
            <AIProvidersSettings />
          </View>
        );

      case 'ai_niches':
        return (
          <View style={styles.workspaceSection}>
            {hasAI ? <ContentNichesSettings /> : (
              <View style={{ gap: 16 }}>
                <Text style={[styles.footnote, { color: colors.mutedForeground }]}>Niches tell the AI who you write for, and give you a fresh idea every day. Add an AI provider first.</Text>
                <Button label="Set up AI" onPress={() => setActiveWorkspace('ai_providers')} />
              </View>
            )}
          </View>
        );

      case 'about':
        return (
          <View style={styles.workspaceSection}>
            <AboutWorkspace
              scriptCount={scripts.length + sleeping.missing}
              goalCount={goals.length}
              categoryCount={categories.length}
              onResetApp={handleResetApp}
            />
          </View>
        );

      case 'menu':
      default:
        return (
          <View style={styles.menuWorkspaceContainer}>
            <DarkModeDropdown variant="segmented" />
            {[filteredWorkspaceItems.filter(i => i.id === 'cms'), filteredWorkspaceItems.filter(i => i.id !== 'cms' && i.id !== 'appearance')].map((items, g) => items.length > 0 && (
              <View key={g} style={[styles.menuCardGroup, { backgroundColor: colors.card }]}>
                {items.map((item, i) => (
                  <Row
                    key={item.id} icon={item.icon} label={item.title} last={i === items.length - 1} onPress={() => selectWorkspace(item.id)}
                    value={item.id === 'cms' ? (account ? (account.ended ? 'Sign in again' : 'Signed in') : 'Not signed in') : undefined}
                    right={item.isExternalLink ? <Feather name="external-link" size={16} color={colors.notStarted} /> : undefined}
                  />
                ))}
              </View>
            ))}

            <CmsPromoCard />

            <Text style={[styles.footnote, { color: colors.mutedForeground }]}>Your scripts are stored on this phone. They go to CMS only if you sign in and tap Sync.</Text>
          </View>
        );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.mainHeader, { paddingTop: edges.top + 6 }]}>
        <IconButton icon="chevron-left" label="Back" onPress={() => (atMenu ? router.back() : setActiveWorkspace('menu'))} />
        <View style={{ flex: 1 }} />
      </View>
      <Text accessibilityRole="header" style={[styles.pageTitle, { color: colors.foreground }]}>{currentHeaderTitle}</Text>
      {atMenu && (
        <View style={[styles.searchBar, { backgroundColor: colors.card }]}>
          <Feather name="search" size={17} color={colors.mutedForeground} />
          <TextInput style={[styles.searchInput, { color: colors.foreground }]} placeholder="Search settings" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Search settings" value={searchQuery} onChangeText={setSearchQuery} />
          {searchQuery.length > 0 && <Pressable onPress={() => setSearchQuery('')} hitSlop={14} accessibilityRole="button" accessibilityLabel="Clear search"><Feather name="x-circle" size={17} color={colors.mutedForeground} /></Pressable>}
        </View>
      )}

      {/* Body Content Layout */}
      {isDesktop ? (
        // Desktop / Tablet Split Sidebar Workspace View
        <View style={styles.desktopLayout}>
          {/* Left Sidebar Menu */}
          <View style={[styles.sidebar, { borderRightColor: colors.border, borderRightWidth: 1 }]}>
            <View style={{ marginBottom: 16 }}>
              <DarkModeDropdown variant="segmented" />
            </View>
            {filteredWorkspaceItems.map(item => {
              const isActive = activeWorkspace === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => selectWorkspace(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${item.title} workspace`}
                  style={({ pressed }) => [
                    styles.sidebarItem,
                    {
                      backgroundColor: isActive
                        ? colors.primary + '20'
                        : pressed
                        ? colors.muted
                        : 'transparent',
                      borderColor: isActive ? colors.primary + '50' : 'transparent',
                      borderRadius: colors.radius,
                    },
                  ]}
                >
                  <Feather
                    name={item.icon}
                    size={18}
                    color={item.isExternalLink ? colors.primary : isActive ? colors.primary : colors.mutedForeground}
                  />
                  <Text
                    style={[
                      styles.sidebarItemTitle,
                      {
                        color: item.isExternalLink ? colors.primary : isActive ? colors.foreground : colors.mutedForeground,
                        fontFamily: isActive ? 'Inter_600SemiBold' : 'Inter_400Regular',
                        flex: 1,
                      },
                    ]}
                  >
                    {item.title}
                  </Text>
                  {item.isExternalLink && (
                    <Feather name="external-link" size={14} color={colors.primary} />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Right Workspace Main Detail Content */}
          <ScrollView
            style={styles.desktopContentArea}
            contentContainerStyle={{
              padding: 24,
              paddingBottom: edges.tabs + 32 + syncBar,
            }}
            showsVerticalScrollIndicator={false}
          >
            {renderWorkspaceDetail()}
          </ScrollView>
        </View>
      ) : (
        // Mobile Stack Scroll View
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: edges.tabs + 32 + syncBar,
          }}
          showsVerticalScrollIndicator={false}
        >
          {renderWorkspaceDetail()}
        </ScrollView>
      )}

      {/* Category Creation / Editing Modal */}
      <Modal visible={modalVisible} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setModalVisible(false)}>
        <View style={[styles.modalContainer, { paddingTop: edges.top }, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setModalVisible(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </Pressable>
            <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'Inter_700Bold' }]}>
              {editCat ? 'Edit Category' : 'New Category'}
            </Text>
            <Pressable
              onPress={handleSave}
              accessibilityRole="button"
              accessibilityLabel="Save category"
              hitSlop={8}
            >
              <Text style={{ color: canSave ? colors.primary : colors.mutedForeground, fontFamily: 'Inter_600SemiBold', fontSize: 16 }}>
                Save
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 24 }} keyboardShouldPersistTaps="handled">
            {/* Category Name Input */}
            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Name</Text>
              <TextInput
                style={[
                  styles.inputField,
                  {
                    backgroundColor: colors.muted,
                    borderColor: nameTouched && !canSave ? colors.destructive : colors.border,
                    color: colors.foreground,
                    borderRadius: colors.radius,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
                value={catName}
                onChangeText={setCatName}
                onBlur={() => setNameTouched(true)}
                placeholder="e.g. Tutorials, Vlogs, Tech Startups"
                placeholderTextColor={colors.mutedForeground}
                autoFocus
                maxLength={40}
                returnKeyType="done"
                onSubmitEditing={handleSave}
              />
              {nameTouched && isDuplicateName && (
                <Text style={{ color: colors.destructive, fontFamily: 'Inter_400Regular', fontSize: 12 }}>
                  A category named "{trimmedName}" already exists
                </Text>
              )}
              {nameTouched && trimmedName.length === 0 && (
                <Text style={{ color: colors.destructive, fontFamily: 'Inter_400Regular', fontSize: 12 }}>
                  Category name can't be empty
                </Text>
              )}
            </View>

            {/* Color Selector Swatches */}
            <View style={{ gap: 12 }}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium' }]}>Color</Text>
              <View style={styles.colorGrid}>
                {PALETTE.map(c => (
                  <Pressable
                    key={c}
                    onPress={() => { setCatColor(c); Haptics.selectionAsync(); }}
                    accessibilityRole="button"
                    accessibilityLabel={`Choose color ${c}`}
                    accessibilityState={{ selected: catColor === c }}
                    hitSlop={4}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: c },
                      catColor === c && styles.colorSwatchSelected,
                    ]}
                  >
                    {catColor === c && (
                      <Feather name="check" size={16} color={LIGHT_SWATCHES.has(c) ? '#1F2937' : '#FFFFFF'} />
                    )}
                  </Pressable>
                ))}
              </View>
              {/* Preview */}
              <View style={{ gap: 6 }}>
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground, fontFamily: 'Inter_500Medium', fontSize: 11 }]}>Preview</Text>
                <View style={[styles.preview, { backgroundColor: catColor + '20', borderColor: catColor + '60', borderRadius: 20 }]}>
                  <View style={[styles.catDot, { backgroundColor: catColor }]} />
                  <Text style={{ color: catColor, fontFamily: 'Inter_500Medium', fontSize: 14 }}>
                    {trimmedName || 'Category name'}
                  </Text>
                </View>
              </View>
            </View>

            {editCat && (
              <Pressable
                onPress={handleDelete}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${editCat.name} category`}
                style={({ pressed }) => [
                  styles.deleteBtn,
                  { borderColor: colors.destructive + '60', borderRadius: colors.radius, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="trash-2" size={16} color={colors.destructive} />
                <Text style={{ color: colors.destructive, fontFamily: 'Inter_500Medium', fontSize: 15 }}>Delete Category</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mainHeader: { flexDirection: 'row', paddingHorizontal: 8 },
  pageTitle: { fontSize: 32, lineHeight: 42, letterSpacing: -0.9, paddingHorizontal: 20, paddingBottom: 12, fontFamily: 'Inter_700Bold' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, marginHorizontal: 16, marginBottom: 4, paddingHorizontal: 14, borderRadius: 14 },
  searchInput: { flex: 1, fontSize: 16, minHeight: 46, fontFamily: 'Inter_400Regular' },
  menuWorkspaceContainer: { gap: 16 },
  footnote: { fontSize: 13, lineHeight: 19, paddingHorizontal: 4, fontFamily: 'Inter_400Regular' },
  menuCardGroup: { borderRadius: 18, paddingHorizontal: 16 },
  workspaceSection: {
    gap: 20,
  },
  desktopLayout: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 280,
    padding: 16,
    gap: 6,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
  },
  sidebarItemTitle: {
    fontSize: 14,
  },
  desktopContentArea: {
    flex: 1,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
  },
  fieldLabel: {
    fontSize: 12,
    letterSpacing: 0.5,
  },
  inputField: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    borderWidth: 1,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorSwatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  catDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1,
  },
});