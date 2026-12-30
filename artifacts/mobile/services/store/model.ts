import type { Category, Folder, Goal, Script, TodoItem } from '../../types';
import { bumpActivity, type ActivityLog, type DayActivity } from '../../utils/activity';

/** Everything the app stores, and every change to it, as plain functions. Saving is in persist.ts, the CMS in sync.ts. */

export type Kind = 'folder' | 'category' | 'goal' | 'todo' | 'script';

/** One item that differs from the CMS. However often it is edited, it stays one entry. */
export interface PendingChange {
  kind: Kind;
  key: string;
  /** Goes up with every edit, so an edit made during a sync is not taken as sent. */
  rev: number;
  fields: string[];
  deleted?: boolean;
  remoteId?: string;
  /** First upload of this phone's library: the CMS may already have the same script. */
  match?: boolean;
  /** Why the CMS refused it last time. */
  error?: string;
}

export interface CmsAccount {
  userId: string;
  username: string;
  /** Made new at every sign-in; tells this phone's changes apart from others'. */
  device: string;
  /** How far this phone has synced. */
  cursor: number;
  /** Scripts in the CMS that were completed over a month ago. */
  older: number;
  lastSyncedAt: string | null;
  lastCheckedAt: string | null;
  /** The CMS said it has something new for this phone. */
  news: boolean;
  /** The sign-in is no longer valid. Changes keep collecting until the person signs in again. */
  ended: boolean;
}

export interface AppState {
  scripts: Script[];
  folders: Folder[];
  categories: Category[];
  goals: Goal[];
  todos: TodoItem[];
  activity: ActivityLog;
  pending: Record<string, PendingChange>;
  /** null: not signed in. Nothing is tracked and nothing leaves the phone. */
  account: CmsAccount | null;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_work', name: 'Work', color: '#3B82F6' },
  { id: 'cat_personal', name: 'Personal', color: '#10B981' },
  { id: 'cat_creative', name: 'Creative', color: '#8B5CF6' },
];

export const EMPTY_STATE: AppState = {
  scripts: [], folders: [], categories: DEFAULT_CATEGORIES, goals: [], todos: [], activity: {}, pending: {}, account: null,
};

export const LISTS = { folder: 'folders', category: 'categories', goal: 'goals', todo: 'todos', script: 'scripts' } as const;

export const generateId = () => Date.now().toString() + Math.random().toString(36).slice(2, 11);

const DAY = 86_400_000;
const untouchedFor = (s: Script, days: number) => s.status === 'completed' && Date.now() - new Date(s.modifiedAt).getTime() > days * DAY;
/** Finished over a week ago: out of the normal lists. */
export const isArchived = (s: Script) => untouchedFor(s, 7);
/** Finished over a month ago: hidden, only counted, and not synced again until somebody edits it. */
export const isSleeping = (s: Script) => untouchedFor(s, 30);

// ── Tracking ─────────────────────────────────────────────────────────────────

export function track(state: AppState, kind: Kind, key: string, fields: string[], extra: Partial<PendingChange> = {}): AppState {
  if (!state.account || (!fields.length && !extra.deleted)) return state;
  const id = `${kind}:${key}`;
  const old = state.pending[id];
  return {
    ...state,
    pending: {
      ...state.pending,
      [id]: { kind, key, match: old?.match, ...extra, rev: (old?.rev ?? 0) + 1, fields: [...new Set([...(old?.fields ?? []), ...fields])] },
    },
  };
}

const ALL_FIELDS: Record<Kind, string[]> = {
  folder: ['name', 'color', 'description'],
  category: ['name', 'color'],
  goal: ['title', 'targetValue', 'deadline', 'currentProgress'],
  todo: ['text', 'completed', 'priority', 'dueDate'],
  script: ['title', 'notes', 'reference', 'status', 'deadline', 'goalId', 'folderId', 'categoryIds'],
};
export const allFields = (kind: Kind) => ALL_FIELDS[kind];

const changedFields = <T extends object>(kind: Kind, before: T, after: T) =>
  ALL_FIELDS[kind].filter(f => JSON.stringify(before[f as keyof T] ?? null) !== JSON.stringify(after[f as keyof T] ?? null));

const log = (state: AppState, change: Partial<DayActivity>): AppState => ({ ...state, activity: bumpActivity(state.activity, change) });

/** A script linked to a goal counts once toward it. The CMS counts the same way, so this isn't sent. */
function countLink(state: AppState, from: string | undefined, to: string | undefined): AppState {
  if (from === to) return state;
  return {
    ...state,
    goals: state.goals.map(g => {
      const delta = Number(g.id === to) - Number(g.id === from);
      if (!delta) return g;
      const currentProgress = Math.max(0, g.currentProgress + delta);
      return { ...g, currentProgress, completed: currentProgress >= g.targetValue };
    }),
  };
}

// ── Scripts ──────────────────────────────────────────────────────────────────

export function newScript(data: Partial<Script>, now = new Date().toISOString()): Script {
  return {
    id: data.id ?? generateId(),
    title: data.title ?? 'Untitled Script',
    notes: data.notes ?? '',
    reference: data.reference ?? '',
    status: data.status ?? 'not_started',
    categoryIds: data.categoryIds ?? [],
    goalId: data.goalId,
    folderId: data.folderId,
    deadline: data.deadline ?? null,
    createdAt: now,
    modifiedAt: now,
  };
}

const withoutCreated = ({ createdAt: _, ...rest }: Script): Partial<Script> => rest;

export function addScript(state: AppState, script: Script): AppState {
  // Saved twice in a row, on leaving the editor say: still one script.
  if (state.scripts.some(s => s.id === script.id)) return editScript(state, script.id, withoutCreated(script), { countWrite: false });
  let next: AppState = { ...state, scripts: [script, ...state.scripts] };
  next = countLink(next, undefined, script.goalId);
  next = log(next, { writes: 1, done: script.status === 'completed' ? 1 : 0 });
  return track(next, 'script', script.id, allFields('script'));
}

/** Imported scripts are not written today and don't count toward the streak. */
export function importScripts(state: AppState, scripts: Script[]): AppState {
  let next: AppState = { ...state, scripts: [...scripts, ...state.scripts] };
  for (const s of scripts) {
    // The CMS counts a linked script toward its goal however it got there; show the same here.
    if (state.account) next = countLink(next, undefined, s.goalId);
    next = track(next, 'script', s.id, allFields('script'));
  }
  return next;
}

/** `countWrite` false: more typing in the same sitting, which already counted as one write. */
export function editScript(state: AppState, id: string, updates: Partial<Script>, { countWrite = true } = {}): AppState {
  const before = state.scripts.find(s => s.id === id);
  if (!before) return state;
  const after: Script = { ...before, ...updates, id, modifiedAt: new Date().toISOString() };
  const fields = changedFields('script', before, after);
  if (!fields.length) return state;
  let next: AppState = { ...state, scripts: state.scripts.map(s => (s.id === id ? after : s)) };
  next = countLink(next, before.goalId, after.goalId);
  const wrote = countWrite && (before.title !== after.title || before.notes !== after.notes);
  const done = Number(after.status === 'completed') - Number(before.status === 'completed');
  if (wrote || done !== 0) next = log(next, { writes: wrote ? 1 : 0, done });
  return track(next, 'script', id, fields);
}

export function removeScripts(state: AppState, ids: string[]): AppState {
  const gone = state.scripts.filter(s => ids.includes(s.id));
  let next: AppState = { ...state, scripts: state.scripts.filter(s => !ids.includes(s.id)) };
  for (const s of gone) {
    // With an account the CMS takes the script off its goal; show the same here.
    if (state.account) next = countLink(next, s.goalId, undefined);
    next = trackDelete(next, 'script', s);
  }
  return next;
}

const trackDelete = (state: AppState, kind: Kind, item: { id: string; remoteId?: string }) =>
  track(state, kind, item.id, [], { deleted: true, remoteId: item.remoteId });

export const moveScripts = (state: AppState, ids: string[], folderId: string | undefined) =>
  ids.reduce((s, id) => editScript(s, id, { folderId }), state);

// ── Folders and categories ───────────────────────────────────────────────────

const addTo = <K extends Kind>(state: AppState, kind: K, item: AppState[(typeof LISTS)[K]][number], where: 'start' | 'end' = 'start'): AppState => {
  const list = state[LISTS[kind]] as { id: string }[];
  return track({ ...state, [LISTS[kind]]: where === 'start' ? [item, ...list] : [...list, item] }, kind, item.id, allFields(kind));
};

function editIn(state: AppState, kind: Kind, id: string, updates: object): AppState {
  const list = state[LISTS[kind]] as { id: string }[];
  const before = list.find(i => i.id === id);
  if (!before) return state;
  const after = { ...before, ...updates, id };
  return track({ ...state, [LISTS[kind]]: list.map(i => (i.id === id ? after : i)) }, kind, id, changedFields(kind, before, after));
}

export const addFolder = (state: AppState, folder: Folder) => addTo(state, 'folder', folder, 'end');
export const editFolder = (state: AppState, id: string, updates: Partial<Folder>) => editIn(state, 'folder', id, updates);

/** The scripts inside stay, in no folder, unless `withScripts`. */
export function removeFolder(state: AppState, id: string, withScripts: boolean): AppState {
  const folder = state.folders.find(f => f.id === id);
  if (!folder) return state;
  let next = withScripts ? removeScripts(state, state.scripts.filter(s => s.folderId === id).map(s => s.id)) : state;
  next = { ...next, folders: next.folders.filter(f => f.id !== id), scripts: next.scripts.map(s => (s.folderId === id ? { ...s, folderId: undefined } : s)) };
  return trackDelete(next, 'folder', folder);
}

export const addCategory = (state: AppState, category: Category) => addTo(state, 'category', category, 'end');
export const editCategory = (state: AppState, id: string, updates: Partial<Category>) => editIn(state, 'category', id, updates);

export function removeCategory(state: AppState, id: string): AppState {
  const category = state.categories.find(c => c.id === id);
  if (!category) return state;
  const next = {
    ...state,
    categories: state.categories.filter(c => c.id !== id),
    scripts: state.scripts.map(s => (s.categoryIds.includes(id) ? { ...s, categoryIds: s.categoryIds.filter(c => c !== id) } : s)),
  };
  return trackDelete(next, 'category', category);
}

// ── Goals and to-dos ─────────────────────────────────────────────────────────

export const addGoal = (state: AppState, goal: Goal) => addTo(state, 'goal', { ...goal, progressAdded: goal.currentProgress });

export function editGoal(state: AppState, id: string, updates: Partial<Goal>): AppState {
  const before = state.goals.find(g => g.id === id);
  if (!before) return state;
  const added = (updates.currentProgress ?? before.currentProgress) - before.currentProgress;
  return editIn(state, 'goal', id, { ...updates, progressAdded: (before.progressAdded ?? 0) + added });
}

export function removeGoal(state: AppState, id: string): AppState {
  const goal = state.goals.find(g => g.id === id);
  if (!goal) return state;
  return trackDelete({ ...state, goals: state.goals.filter(g => g.id !== id), scripts: state.scripts.map(s => (s.goalId === id ? { ...s, goalId: undefined } : s)) }, 'goal', goal);
}

export const addTodo = (state: AppState, todo: TodoItem) => addTo(state, 'todo', todo);
export const editTodo = (state: AppState, id: string, updates: Partial<TodoItem>) => editIn(state, 'todo', id, updates);

export function toggleTodo(state: AppState, id: string): AppState {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return state;
  return log(editTodo(state, id, { completed: !todo.completed }), { done: todo.completed ? -1 : 1 });
}

export const removeTodos = (state: AppState, ids: string[]) => state.todos.filter(t => ids.includes(t.id))
  .reduce((s, t) => trackDelete({ ...s, todos: s.todos.filter(x => x.id !== t.id) }, 'todo', t), state);
