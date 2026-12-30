import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Script, Category, Goal, TodoItem } from '@/types';
import { ActivityLog, DayActivity, bumpActivity, seedActivity } from '@/utils/activity';

const SCRIPTS_KEY = '@scriptvault/scripts';
const CATEGORIES_KEY = '@scriptvault/categories';
const GOALS_KEY = '@scriptvault/goals';
const TODOS_KEY = '@scriptvault/todos';
const ACTIVITY_KEY = '@scriptvault/activity';

export const generateId = () =>
  Date.now().toString() + Math.random().toString(36).substr(2, 9);

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_work', name: 'Work', color: '#3B82F6' },
  { id: 'cat_personal', name: 'Personal', color: '#10B981' },
  { id: 'cat_creative', name: 'Creative', color: '#8B5CF6' },
];

interface DataContextType {
  scripts: Script[];
  categories: Category[];
  goals: Goal[];
  todos: TodoItem[];
  /** Per-day writing and completion counts, used by the dashboard widgets. */
  activity: ActivityLog;
  loading: boolean;
  createScript: (data: Partial<Script>) => Promise<Script>;
  updateScript: (id: string, updates: Partial<Script>) => Promise<void>;
  deleteScript: (id: string) => Promise<void>;
  deleteScripts: (ids: string[]) => Promise<void>;
  createCategory: (name: string, color: string) => Promise<Category>;
  updateCategory: (id: string, name: string, color: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createGoal: (data: Partial<Goal>) => Promise<Goal>;
  updateGoal: (id: string, updates: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  createTodo: (data: Partial<TodoItem>) => Promise<TodoItem>;
  updateTodo: (id: string, updates: Partial<TodoItem>) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  importData: (data: { scripts: Partial<Script>[] }) => Promise<void>;
  exportData: () => { scripts: Script[]; categories: Category[]; goals: Goal[] };
}

const DataContext = createContext<DataContextType | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [activity, setActivity] = useState<ActivityLog>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [scriptsStr, catsStr, goalsStr, todosStr, activityStr] = await Promise.all([
          AsyncStorage.getItem(SCRIPTS_KEY),
          AsyncStorage.getItem(CATEGORIES_KEY),
          AsyncStorage.getItem(GOALS_KEY),
          AsyncStorage.getItem(TODOS_KEY),
          AsyncStorage.getItem(ACTIVITY_KEY),
        ]);
        if (scriptsStr) setScripts(JSON.parse(scriptsStr));
        if (catsStr) setCategories(JSON.parse(catsStr));
        if (goalsStr) setGoals(JSON.parse(goalsStr));
        if (todosStr) setTodos(JSON.parse(todosStr));
        if (activityStr) setActivity(JSON.parse(activityStr));
        else if (scriptsStr) setActivity(seedActivity(JSON.parse(scriptsStr)));
      } catch (_) {
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const saveScripts = (data: Script[]) =>
    AsyncStorage.setItem(SCRIPTS_KEY, JSON.stringify(data));
  const saveCategories = (data: Category[]) =>
    AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(data));
  const saveGoals = (data: Goal[]) =>
    AsyncStorage.setItem(GOALS_KEY, JSON.stringify(data));
  const saveTodos = (data: TodoItem[]) =>
    AsyncStorage.setItem(TODOS_KEY, JSON.stringify(data));

  const logActivity = async (change: Partial<DayActivity>) => {
    const updated = bumpActivity(activity, change);
    setActivity(updated);
    await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(updated));
  };

  const createScript = async (data: Partial<Script>): Promise<Script> => {
    const now = new Date().toISOString();
    const script: Script = {
      id: generateId(),
      title: data.title ?? 'Untitled Script',
      notes: data.notes ?? '',
      reference: data.reference ?? '',
      status: data.status ?? 'not_started',
      categoryIds: data.categoryIds ?? [],
      goalId: data.goalId,
      deadline: data.deadline ?? null,
      createdAt: now,
      modifiedAt: now,
    };
    const updated = [script, ...scripts];
    setScripts(updated);
    await saveScripts(updated);
    await logActivity({ writes: 1, done: script.status === 'completed' ? 1 : 0 });
    return script;
  };

  const updateScript = async (id: string, updates: Partial<Script>) => {
    const updated = scripts.map(s =>
      s.id === id ? { ...s, ...updates, modifiedAt: new Date().toISOString() } : s,
    );
    setScripts(updated);
    await saveScripts(updated);

    const before = scripts.find(s => s.id === id);
    const after = updated.find(s => s.id === id);
    if (!before || !after) return;
    const wrote = before.title !== after.title || before.notes !== after.notes;
    const done = Number(after.status === 'completed') - Number(before.status === 'completed');
    if (wrote || done !== 0) await logActivity({ writes: wrote ? 1 : 0, done });
  };

  const deleteScript = async (id: string) => {
    const updated = scripts.filter(s => s.id !== id);
    setScripts(updated);
    await saveScripts(updated);
  };

  const deleteScripts = async (ids: string[]) => {
    const idSet = new Set(ids);
    const updated = scripts.filter(s => !idSet.has(s.id));
    setScripts(updated);
    await saveScripts(updated);
  };

  const createCategory = async (name: string, color: string): Promise<Category> => {
    const cat: Category = { id: generateId(), name, color };
    const updated = [...categories, cat];
    setCategories(updated);
    await saveCategories(updated);
    return cat;
  };

  const updateCategory = async (id: string, name: string, color: string) => {
    const updated = categories.map(c => (c.id === id ? { ...c, name, color } : c));
    setCategories(updated);
    await saveCategories(updated);
  };

  const deleteCategory = async (id: string) => {
    const updated = categories.filter(c => c.id !== id);
    setCategories(updated);
    await saveCategories(updated);
    const updatedScripts = scripts.map(s => ({
      ...s,
      categoryIds: s.categoryIds.filter(cid => cid !== id),
    }));
    setScripts(updatedScripts);
    await saveScripts(updatedScripts);
  };

  const createGoal = async (data: Partial<Goal>): Promise<Goal> => {
    const goal: Goal = {
      id: generateId(),
      title: data.title ?? 'New Goal',
      targetValue: data.targetValue ?? 10,
      currentProgress: data.currentProgress ?? 0,
      deadline: data.deadline ?? null,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    const updated = [goal, ...goals];
    setGoals(updated);
    await saveGoals(updated);
    return goal;
  };

  const updateGoal = async (id: string, updates: Partial<Goal>) => {
    const updated = goals.map(g => (g.id === id ? { ...g, ...updates } : g));
    setGoals(updated);
    await saveGoals(updated);
  };

  const deleteGoal = async (id: string) => {
    const updated = goals.filter(g => g.id !== id);
    setGoals(updated);
    await saveGoals(updated);
  };

  const createTodo = async (data: Partial<TodoItem>): Promise<TodoItem> => {
    const todo: TodoItem = {
      id: generateId(),
      text: data.text ?? '',
      completed: false,
      priority: data.priority ?? 'medium',
      dueDate: data.dueDate ?? null,
      createdAt: new Date().toISOString(),
    };
    const updated = [todo, ...todos];
    setTodos(updated);
    await saveTodos(updated);
    return todo;
  };

  const updateTodo = async (id: string, updates: Partial<TodoItem>) => {
    const updated = todos.map(t => (t.id === id ? { ...t, ...updates } : t));
    setTodos(updated);
    await saveTodos(updated);
  };

  const deleteTodo = async (id: string) => {
    const updated = todos.filter(t => t.id !== id);
    setTodos(updated);
    await saveTodos(updated);
  };

  const toggleTodo = async (id: string) => {
    const updated = todos.map(t => (t.id === id ? { ...t, completed: !t.completed } : t));
    setTodos(updated);
    await saveTodos(updated);
    const toggled = updated.find(t => t.id === id);
    if (toggled) await logActivity({ done: toggled.completed ? 1 : -1 });
  };

  const importData = async (data: {
    scripts: Partial<Script>[];
  }) => {
    const now = new Date().toISOString();

    // Import scripts only
    const newScripts: Script[] = data.scripts.map(s => ({
      id: generateId(),
      title: s.title ?? 'Untitled Script',
      notes: s.notes ?? '',
      reference: s.reference ?? '',
      status: s.status ?? 'not_started',
      categoryIds: s.categoryIds ?? [],
      goalId: s.goalId,
      deadline: s.deadline ?? null,
      createdAt: now,
      modifiedAt: now,
    }));
    const updatedScripts = [...newScripts, ...scripts];
    setScripts(updatedScripts);
    await saveScripts(updatedScripts);
  };

  const exportData = () => ({
    scripts,
    categories,
    goals,
  });

  return (
    <DataContext.Provider
      value={{
        scripts, categories, goals, todos, activity, loading,
        createScript, updateScript, deleteScript, deleteScripts,
        createCategory, updateCategory, deleteCategory,
        createGoal, updateGoal, deleteGoal,
        createTodo, updateTodo, deleteTodo, toggleTodo,
        importData, exportData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
