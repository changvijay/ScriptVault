import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useColors } from '@/hooks/useColors';
import type { Category, Folder, Goal, Script, TodoItem } from '@/types';
import * as model from '@/services/store/model';
import { EMPTY_STATE, generateId, type AppState } from '@/services/store/model';
import { clearStorage, loadState, saveState } from '@/services/store/persist';

export { generateId };

interface DataContextType extends Omit<AppState, 'pending' | 'account'> {
  loading: boolean;
  createScript: (data: Partial<Script>) => Promise<Script>;
  /** `countWrite: false` when the same sitting already counted as writing today. */
  updateScript: (id: string, updates: Partial<Script>, options?: { countWrite?: boolean }) => Promise<void>;
  deleteScript: (id: string) => Promise<void>;
  deleteScripts: (ids: string[]) => Promise<void>;
  moveScripts: (ids: string[], folderId: string | undefined) => Promise<void>;
  createFolder: (name: string, color: string) => Promise<Folder>;
  updateFolder: (id: string, updates: Partial<Folder>) => Promise<void>;
  deleteFolder: (id: string, withScripts: boolean) => Promise<void>;
  createCategory: (name: string, color: string) => Promise<Category>;
  updateCategory: (id: string, name: string, color: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createGoal: (data: Partial<Goal>) => Promise<Goal>;
  updateGoal: (id: string, updates: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  createTodo: (data: Partial<TodoItem>) => Promise<TodoItem>;
  updateTodo: (id: string, updates: Partial<TodoItem>) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  deleteTodos: (ids: string[]) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  importData: (data: { scripts: Partial<Script>[] }) => Promise<void>;
  exportData: () => Pick<AppState, 'scripts' | 'folders' | 'categories' | 'goals' | 'todos'>;
  resetData: () => Promise<void>;
}

/** For CmsContext: the whole state, and a way to change it. */
interface StoreContextType {
  state: AppState;
  getState: () => AppState;
  change: (fn: (state: AppState) => AppState) => Promise<void>;
}

const DataContext = createContext<DataContextType | null>(null);
const StoreContext = createContext<StoreContextType | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  // Always the newest state, so several changes in a row build on each other and not on what was last drawn.
  const current = useRef<AppState>(EMPTY_STATE);

  useEffect(() => {
    let stale = false;
    loadState().then(
      loaded => {
        if (stale) return;
        current.current = loaded;
        setState(loaded);
        setPhase('ready');
      },
      () => { if (!stale) setPhase('failed'); },
    ).finally(() => SplashScreen.hideAsync());
    return () => { stale = true; };
  }, [attempt]);

  const getState = () => current.current;

  const change = async (fn: (s: AppState) => AppState) => {
    const next = fn(current.current);
    if (next === current.current) return;
    current.current = next;
    setState(next);
    try {
      await saveState(next);
    } catch {
      Alert.alert('Not saved on this phone', 'The phone may be out of storage. Free some space, then make a small change to save again. Don’t close the app until then.');
    }
  };

  const add = async <T,>(item: T, fn: (s: AppState, item: T) => AppState): Promise<T> => {
    await change(s => fn(s, item));
    return item;
  };

  const value: DataContextType = {
    scripts: state.scripts, folders: state.folders, categories: state.categories, goals: state.goals, todos: state.todos, activity: state.activity,
    loading: false,

    createScript: data => add(model.newScript(data), model.addScript),
    updateScript: (id, updates, options) => change(s => model.editScript(s, id, updates, options)),
    deleteScript: id => change(s => model.removeScripts(s, [id])),
    deleteScripts: ids => change(s => model.removeScripts(s, ids)),
    moveScripts: (ids, folderId) => change(s => model.moveScripts(s, ids, folderId)),

    createFolder: (name, color) => add<Folder>({ id: generateId(), name, color, description: '', createdAt: new Date().toISOString() }, model.addFolder),
    updateFolder: (id, updates) => change(s => model.editFolder(s, id, updates)),
    deleteFolder: (id, withScripts) => change(s => model.removeFolder(s, id, withScripts)),

    createCategory: (name, color) => add<Category>({ id: generateId(), name, color }, model.addCategory),
    updateCategory: (id, name, color) => change(s => model.editCategory(s, id, { name, color })),
    deleteCategory: id => change(s => model.removeCategory(s, id)),

    createGoal: data => {
      const targetValue = data.targetValue ?? 10;
      const currentProgress = data.currentProgress ?? 0;
      return add<Goal>({
        id: generateId(), title: data.title ?? 'New Goal', targetValue, currentProgress, deadline: data.deadline ?? null,
        completed: currentProgress >= targetValue, createdAt: new Date().toISOString(),
      }, model.addGoal);
    },
    updateGoal: (id, updates) => change(s => model.editGoal(s, id, updates)),
    deleteGoal: id => change(s => model.removeGoal(s, id)),

    createTodo: data => add<TodoItem>({
      id: generateId(), text: data.text ?? '', completed: false, priority: data.priority ?? 'medium', dueDate: data.dueDate ?? null, createdAt: new Date().toISOString(),
    }, model.addTodo),
    updateTodo: (id, updates) => change(s => model.editTodo(s, id, updates)),
    deleteTodo: id => change(s => model.removeTodos(s, [id])),
    deleteTodos: ids => change(s => model.removeTodos(s, ids)),
    toggleTodo: id => change(s => model.toggleTodo(s, id)),

    importData: data => {
      const now = new Date().toISOString();
      return change(s => model.importScripts(s, data.scripts.map(d => model.newScript(d, now))));
    },
    exportData: () => current.current,
    resetData: async () => {
      await clearStorage();
      await change(() => ({ ...EMPTY_STATE }));
    },
  };

  if (phase === 'loading') return null; // a moment, behind the splash screen
  if (phase === 'failed') return <LoadFailed onRetry={() => { setPhase('loading'); setAttempt(n => n + 1); }} />;
  return (
    <StoreContext.Provider value={{ state, getState, change }}>
      <DataContext.Provider value={value}>{children}</DataContext.Provider>
    </StoreContext.Provider>
  );
}

/** Going on with an empty library would write over the real one, so the app waits here. */
function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const colors = useColors();
  return (
    <View style={[styles.failed, { backgroundColor: colors.background }]}>
      <Text style={[styles.failedTitle, { color: colors.foreground }]}>Couldn’t open your scripts</Text>
      <Text style={[styles.failedText, { color: colors.mutedForeground }]}>Nothing has been deleted. Try again, or restart your phone if this stays.</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" style={[styles.failedBtn, { backgroundColor: colors.primary }]}>
        <Text style={{ color: colors.primaryForeground, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  failedTitle: { fontSize: 19, fontFamily: 'Inter_700Bold' },
  failedText: { fontSize: 14, lineHeight: 20, textAlign: 'center', fontFamily: 'Inter_400Regular' },
  failedBtn: { paddingHorizontal: 22, paddingVertical: 13, borderRadius: 12, marginTop: 8 },
});

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within DataProvider');
  return ctx;
}
