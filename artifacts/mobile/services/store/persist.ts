import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Script } from '@/types';
import { seedActivity } from '@/utils/activity';
import { EMPTY_STATE, type AppState } from './model';

/**
 * Saves the state on the phone. Each script has its own row: Android can't read a row over 2 MB, which one big list of
 * scripts would reach, and an edit writes one script instead of all of them.
 */
const OLD_SCRIPTS_KEY = '@scriptvault/scripts';
const INDEX_KEY = '@scriptvault/script-ids';
const scriptKey = (id: string) => `@scriptvault/script/${id}`;
const KEYS = {
  folders: '@scriptvault/folders',
  categories: '@scriptvault/categories',
  goals: '@scriptvault/goals',
  todos: '@scriptvault/todos',
  activity: '@scriptvault/activity',
  pending: '@scriptvault/pending',
  account: '@scriptvault/cms-account',
} as const;
const PARTS = Object.keys(KEYS) as (keyof typeof KEYS)[];

let saved: AppState | null = null;

export async function loadState(): Promise<AppState> {
  const rows = Object.fromEntries(await AsyncStorage.multiGet([INDEX_KEY, OLD_SCRIPTS_KEY, ...Object.values(KEYS)]));
  const read = <T,>(raw: string | null | undefined, fallback: T): T => (raw ? (JSON.parse(raw) as T) : fallback);

  let scripts: Script[];
  if (rows[INDEX_KEY]) {
    const ids = JSON.parse(rows[INDEX_KEY]) as string[];
    const stored = await AsyncStorage.multiGet(ids.map(scriptKey));
    const byKey = new Map(stored);
    scripts = ids.flatMap(id => { const raw = byKey.get(scriptKey(id)); return raw ? [JSON.parse(raw) as Script] : []; });
  } else {
    scripts = read<Script[]>(rows[OLD_SCRIPTS_KEY], []);
  }

  const state: AppState = { ...EMPTY_STATE, scripts };
  for (const part of PARTS) Object.assign(state, { [part]: read(rows[KEYS[part]], state[part]) });
  if (!rows[KEYS.activity] && scripts.length) state.activity = seedActivity(scripts);

  if (rows[INDEX_KEY]) saved = state;
  else {
    await write(state); // first start after the update: move the scripts to their own rows, then drop the old list
    await AsyncStorage.removeItem(OLD_SCRIPTS_KEY);
  }
  return state;
}

async function write(state: AppState) {
  const before = saved;
  const set: [string, string][] = PARTS.filter(p => before?.[p] !== state[p]).map(p => [KEYS[p], JSON.stringify(state[p])]);
  let gone: string[] = [];
  if (before?.scripts !== state.scripts) {
    const old = new Map(before?.scripts.map(s => [s.id, s]));
    for (const s of state.scripts) if (old.get(s.id) !== s) set.push([scriptKey(s.id), JSON.stringify(s)]);
    const now = new Set(state.scripts.map(s => s.id));
    gone = [...old.keys()].filter(id => !now.has(id));
    set.push([INDEX_KEY, JSON.stringify(state.scripts.map(s => s.id))]);
  }
  // One transaction: scripts, their queue entries and the sync position never disagree.
  if (set.length) await AsyncStorage.multiSet(set);
  if (gone.length) await AsyncStorage.multiRemove(gone.map(scriptKey));
  saved = state;
}

/** Erases everything the app stores, AI settings included. */
export async function clearStorage() {
  await running?.catch(() => {});
  await AsyncStorage.clear();
  saved = null;
}

let latest: AppState | null = null;
let running: Promise<void> | null = null;

/** Saves the newest state; calls made while a save is running become one more save. */
export function saveState(state: AppState): Promise<void> {
  latest = state;
  running ??= (async () => {
    try {
      while (latest) { const next = latest; latest = null; await write(next); }
    } finally {
      running = null;
    }
  })();
  return running;
}
