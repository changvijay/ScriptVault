import type { Category, Folder, Goal, Script, ScriptStatus, TodoItem } from '../../types';
import { LISTS, allFields, generateId, isSleeping, newScript, track, type AppState, type CmsAccount, type Kind, type PendingChange } from './model';

/** Turns the phone's changes into a request to the CMS, and the CMS's answer into the phone's new state. No network here. */

export interface RemoteItems {
  folder: { id: string | number; name: string; color: string; description: string; created_at: string }[];
  category: { id: string | number; name: string; color: string }[];
  goal: { id: string | number; title: string; target_value: number; current_progress: number; deadline: string | null; completed: boolean; created_at: string }[];
  todo: { id: string | number; text: string; completed: boolean; priority: TodoItem['priority']; due_date: string | null; created_at: string }[];
  script: RemoteScript[];
}

export interface RemoteScript {
  id: string | number; title: string; notes: string; reference: string; status: ScriptStatus; deadline: string | null;
  goal_id: string | number | null; folder_id: string | number | null; category_ids: (string | number)[]; created_at: string; modified_at: string;
}

export interface SyncResponse {
  cursor: number;
  older: number;
  items: RemoteItems;
  deleted: { kind: Kind; id: string }[];
  existing: Record<Kind, string[]> | null;
  ids: { kind: Kind; key: string; id: string }[];
  rejected: { kind: Kind; key: string; error: string }[];
  conflicts: { key: string; id: string }[];
}

export interface Change {
  kind: Kind;
  key: string;
  id?: string;
  deleted?: boolean;
  match?: boolean;
  fields?: string[];
  data?: Record<string, unknown>;
}

export interface Batch {
  changes: Change[];
  /** What went out: the revision of each entry, and a goal's running total. */
  sent: Record<string, { rev: number; added?: number }>;
  more: boolean;
}

const KINDS: Kind[] = ['folder', 'category', 'goal', 'todo', 'script'];
const MAX_CHANGES = 150;
/** The CMS takes 1 MB. Tamil and Hindi letters are 3 bytes each. */
const MAX_CHARS = 300_000;
const MAX_NOTES = 100_000;
const TEXT = ['title', 'notes', 'reference'];

const REMOTE_FIELD: Record<string, string> = {
  title: 'title', notes: 'notes', reference: 'reference', status: 'status', deadline: 'deadline', goalId: 'goal_id', folderId: 'folder_id', categoryIds: 'category_ids',
};

type Item = { id: string; remoteId?: string };
const listOf = (state: AppState, kind: Kind) => state[LISTS[kind]] as Item[];

/** The CMS's id, or the phone's own id for something the CMS hears about in the same sync. */
const ref = (state: AppState, kind: Kind, id: string | undefined) => {
  const item = id ? listOf(state, kind).find(i => i.id === id) : undefined;
  return item ? item.remoteId ?? `key:${item.id}` : null;
};

function dataOf(state: AppState, kind: Kind, item: Item): Record<string, unknown> {
  switch (kind) {
    case 'folder': { const f = item as Folder; return { name: f.name, color: f.color, description: f.description }; }
    case 'category': { const c = item as Category; return { name: c.name, color: c.color }; }
    case 'goal': { const g = item as Goal; return { title: g.title, target_value: g.targetValue, deadline: g.deadline, progress_added: g.progressAdded ?? 0 }; }
    case 'todo': { const t = item as TodoItem; return { text: t.text, completed: t.completed, priority: t.priority, due_date: t.dueDate }; }
    case 'script': {
      const s = item as Script;
      return {
        title: s.title, notes: s.notes, reference: s.reference, status: s.status, deadline: s.deadline,
        goal_id: ref(state, 'goal', s.goalId), folder_id: ref(state, 'folder', s.folderId),
        category_ids: s.categoryIds.map(c => ref(state, 'category', c)).filter(Boolean),
        created_at: s.createdAt, modified_at: s.modifiedAt,
      };
    }
  }
}

/** Folders, categories and goals that were kept off the CMS go up once a script that is sent uses them. */
export function queueMissingRefs(state: AppState): AppState {
  let next = state;
  for (const p of Object.values(state.pending)) {
    if (p.kind !== 'script' || p.deleted) continue;
    const s = state.scripts.find(x => x.id === p.key);
    if (!s) continue;
    const uses: [Kind, string | undefined][] = [['folder', s.folderId], ['goal', s.goalId], ...s.categoryIds.map((c): [Kind, string] => ['category', c])];
    for (const [kind, id] of uses) {
      const item = id ? listOf(next, kind).find(i => i.id === id) : undefined;
      if (item && !item.remoteId && !next.pending[`${kind}:${item.id}`]) next = track(next, kind, item.id, allFields(kind));
    }
  }
  return next;
}

/** The next request's changes: only what changed, each item once, in its latest form. `skip` holds entries already tried in this sync. */
export function nextBatch(state: AppState, skip: Set<string> = new Set()): Batch {
  const batch: Batch = { changes: [], sent: {}, more: false };
  let chars = 0;
  const waiting = Object.entries(state.pending).filter(([id]) => !skip.has(id))
    .sort(([, a], [, b]) => Number(!!a.deleted) - Number(!!b.deleted) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  for (const [id, p] of waiting) {
    const item = listOf(state, p.kind).find(i => i.id === p.key);
    if (!p.deleted && !item) continue;
    const change: Change = p.deleted
      ? { kind: p.kind, key: p.key, id: p.remoteId, deleted: true }
      : {
        kind: p.kind, key: p.key, id: item!.remoteId, data: dataOf(state, p.kind, item!),
        ...(p.kind === 'script' && { fields: p.fields.map(f => REMOTE_FIELD[f]).filter(Boolean), ...(p.match && { match: true }) }),
      };
    // Too long for the CMS whatever we do; it would only block the others. See tooLong.
    if (p.kind === 'script' && item && (item as Script).notes.length > MAX_NOTES) continue;
    const size = JSON.stringify(change).length;
    if (batch.changes.length && (batch.changes.length >= MAX_CHANGES || chars + size > MAX_CHARS)) { batch.more = true; break; }
    chars += size;
    batch.changes.push(change);
    batch.sent[id] = { rev: p.rev, ...(p.kind === 'goal' && item && { added: (item as Goal).progressAdded ?? 0 }) };
  }
  return batch;
}

/** Marks scripts the CMS can't take, so the person learns why they stay on the phone. */
export function markTooLong(state: AppState): AppState {
  const long = state.scripts.filter(s => s.notes.length > MAX_NOTES && state.pending[`script:${s.id}`]);
  if (!long.length) return state;
  const pending = { ...state.pending };
  for (const s of long) pending[`script:${s.id}`] = { ...pending[`script:${s.id}`], error: 'Longer than 100,000 characters.' };
  return { ...state, pending };
}

const without = (pending: AppState['pending'], id: string) => Object.fromEntries(Object.entries(pending).filter(([k]) => k !== id));

/** Two items on the phone turned out to be one in the CMS (the same folder name, say): keep one. */
function joinDuplicates(state: AppState, kind: Kind, keep: string, drop: string): AppState {
  if (keep === drop) return state;
  const swap = (id: string | undefined) => (id === drop ? keep : id);
  return {
    ...state,
    [LISTS[kind]]: listOf(state, kind).filter(i => i.id !== drop),
    scripts: kind === 'script' ? state.scripts.filter(s => s.id !== drop) : state.scripts.map(s => ({
      ...s,
      folderId: kind === 'folder' ? swap(s.folderId) : s.folderId,
      goalId: kind === 'goal' ? swap(s.goalId) : s.goalId,
      categoryIds: kind === 'category' ? [...new Set(s.categoryIds.map(c => swap(c)!))] : s.categoryIds,
    })),
    pending: without(state.pending, `${kind}:${drop}`),
  };
}

/** Removes something deleted in the CMS. Unsent work on a script is not thrown away: it goes up again as a new script. */
function dropRemote(state: AppState, kind: Kind, item: Item): AppState {
  const id = `${kind}:${item.id}`;
  const p = state.pending[id];
  if (kind === 'script' && p && !p.deleted) {
    const next = { ...state, scripts: state.scripts.map(s => (s.id === item.id ? { ...s, remoteId: undefined } : s)) };
    return track(next, 'script', item.id, allFields('script'));
  }
  const same = (x: string | undefined) => (x === item.id ? undefined : x);
  return {
    ...state,
    [LISTS[kind]]: listOf(state, kind).filter(i => i.id !== item.id),
    pending: without(state.pending, id),
    ...(kind !== 'script' && kind !== 'todo' && {
      scripts: state.scripts.map(s => ({
        ...s,
        folderId: kind === 'folder' ? same(s.folderId) : s.folderId,
        goalId: kind === 'goal' ? same(s.goalId) : s.goalId,
        categoryIds: kind === 'category' ? s.categoryIds.filter(c => c !== item.id) : s.categoryIds,
      })),
    }),
  };
}

/** Keeps the phone's text next to the CMS's version of the same script. */
function keepPhoneCopy(state: AppState, script: Script): AppState {
  const mark = ' (phone copy)';
  const copy: Script = {
    ...newScript({ ...script, id: undefined, title: script.title.slice(0, 200 - mark.length) + mark, goalId: undefined }),
    createdAt: script.createdAt,
  };
  return track({ ...state, scripts: [copy, ...state.scripts] }, 'script', copy.id, allFields('script'));
}

const sameText = (s: Script, r: RemoteScript) => s.title.trim() === r.title && s.notes === r.notes && s.reference.trim() === r.reference;

function takeRemote(state: AppState, kind: Kind, remote: RemoteItems[Kind][number], sent: Batch['sent']): AppState {
  const remoteId = String(remote.id);
  const list = listOf(state, kind);
  const local = list.find(i => i.remoteId === remoteId);
  const pendingId = local ? `${kind}:${local.id}` : '';
  let p: PendingChange | undefined = state.pending[pendingId];
  if (p?.deleted || Object.values(state.pending).some(x => x.deleted && x.kind === kind && x.remoteId === remoteId)) return state; // deleted here a moment ago
  let next = state;

  if (kind === 'script' && local && p?.fields.some(f => TEXT.includes(f)) && !sameText(local as Script, remote as RemoteScript)) {
    next = keepPhoneCopy({ ...next, pending: without(next.pending, pendingId) }, local as Script);
    p = undefined;
  }

  const localOf = (k: Kind, id: string | number | null) => (id == null ? undefined : listOf(next, k).find(i => i.remoteId === String(id))?.id);
  let value: object;
  if (kind === 'script') {
    const r = remote as RemoteScript;
    value = {
      title: r.title, notes: r.notes, reference: r.reference, status: r.status, deadline: r.deadline,
      goalId: localOf('goal', r.goal_id), folderId: localOf('folder', r.folder_id),
      categoryIds: r.category_ids.map(c => localOf('category', c)).filter((c): c is string => !!c),
      createdAt: new Date(r.created_at).toISOString(), modifiedAt: new Date(r.modified_at).toISOString(),
    };
  } else if (kind === 'goal') {
    const r = remote as RemoteItems['goal'][number];
    const g = local as Goal | undefined;
    // +1s tapped while the sync was running are not in the CMS's number yet.
    const since = g ? (g.progressAdded ?? 0) - (sent[pendingId]?.added ?? (p ? 0 : g.progressAdded ?? 0)) : 0;
    const currentProgress = Math.max(0, r.current_progress + (p ? since : 0));
    value = { title: r.title, targetValue: r.target_value, currentProgress, deadline: r.deadline, completed: currentProgress >= r.target_value, createdAt: new Date(r.created_at).toISOString() };
  } else if (kind === 'todo') {
    const r = remote as RemoteItems['todo'][number];
    value = { text: r.text, completed: r.completed, priority: r.priority, dueDate: r.due_date, createdAt: new Date(r.created_at).toISOString() };
  } else if (kind === 'folder') {
    const r = remote as RemoteItems['folder'][number];
    value = { name: r.name, color: r.color, description: r.description, createdAt: new Date(r.created_at).toISOString() };
  } else {
    const r = remote as RemoteItems['category'][number];
    value = { name: r.name, color: r.color };
  }

  if (local) {
    // Fields edited here and not sent yet stay as they are; they go up with the next sync.
    const keep = Object.fromEntries((p?.fields ?? []).filter(f => f !== 'currentProgress').map(f => [f, local[f as keyof Item]]));
    return { ...next, [LISTS[kind]]: listOf(next, kind).map(i => (i.id === local.id ? { ...i, ...value, ...keep } : i)) };
  }
  const wanted = `cms_${remoteId}`;
  const id = list.some(i => i.id === wanted) ? generateId() : wanted;
  return { ...next, [LISTS[kind]]: [{ id, remoteId, ...value }, ...listOf(next, kind)] };
}

/** The phone's state after one answer. Never touches the activity log: the streak counts writing on this phone only. */
export function applyResponse(before: AppState, sent: Batch['sent'], res: SyncResponse, now = new Date().toISOString()): AppState {
  if (!before.account) return before;
  let state = before;

  for (const { kind, key, id } of res.ids) {
    const item = listOf(state, kind).find(i => i.id === key);
    const pendingId = `${kind}:${key}`;
    if (!item) {
      // Deleted while it was on its way: now the CMS can be told which one.
      if (state.pending[pendingId]) state = { ...state, pending: { ...state.pending, [pendingId]: { ...state.pending[pendingId], remoteId: id } } };
      continue;
    }
    const twin = listOf(state, kind).find(i => i.remoteId === id && i.id !== key);
    state = { ...state, [LISTS[kind]]: listOf(state, kind).map(i => (i.id === key ? { ...i, remoteId: id } : i)) };
    if (twin) state = joinDuplicates(state, kind, twin.id, key);
  }

  const refused = new Map(res.rejected.map(r => [`${r.kind}:${r.key}`, r.error]));
  const pending: AppState['pending'] = {};
  for (const [id, p] of Object.entries(state.pending)) {
    if (refused.has(id)) pending[id] = { ...p, error: refused.get(id) };
    else if (sent[id]?.rev !== p.rev) pending[id] = p;
  }
  state = { ...state, pending };

  for (const { key, id } of res.conflicts) {
    const mine = state.scripts.find(s => s.id === key);
    const theirs = res.items.script.find(s => String(s.id) === id);
    if (mine && theirs && !sameText(mine, theirs)) state = keepPhoneCopy({ ...state, pending: without(state.pending, `script:${key}`) }, mine);
  }

  for (const { kind, id } of res.deleted) {
    const item = listOf(state, kind).find(i => i.remoteId === id);
    if (item) state = dropRemote(state, kind, item);
    else state = { ...state, pending: Object.fromEntries(Object.entries(state.pending).filter(([, p]) => !(p.deleted && p.kind === kind && p.remoteId === id))) };
  }
  if (res.existing) {
    for (const kind of KINDS) {
      const alive = new Set(res.existing[kind]);
      for (const item of listOf(state, kind).filter(i => i.remoteId && !alive.has(i.remoteId))) state = dropRemote(state, kind, item);
    }
  }
  for (const kind of KINDS) for (const remote of res.items[kind]) state = takeRemote(state, kind, remote, sent);

  return { ...state, account: { ...before.account, cursor: res.cursor, older: res.older, lastSyncedAt: now, lastCheckedAt: now, news: false, ended: false } };
}

// ── Signing in and out ───────────────────────────────────────────────────────

/** First sign-in: pairs what is the same on both sides, then takes the rest of the CMS's items. */
export function linkAccount(before: AppState, account: CmsAccount, res: SyncResponse): AppState {
  let state: AppState = { ...detach(before), account };
  const pair = <R extends { id: string | number }>(kind: Kind, remotes: R[], same: (local: never, remote: R) => boolean) => {
    const free = [...remotes];
    state = {
      ...state,
      [LISTS[kind]]: listOf(state, kind).map(item => {
        const at = free.findIndex(r => same(item as never, r));
        return at < 0 ? item : { ...item, remoteId: String(free.splice(at, 1)[0].id) };
      }),
    };
  };
  const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  pair('folder', res.items.folder, (l: Folder, r) => eq(l.name, r.name));
  pair('category', res.items.category, (l: Category, r) => eq(l.name, r.name));
  pair('goal', res.items.goal, (l: Goal, r) => eq(l.title, r.title) && l.targetValue === r.target_value);
  pair('todo', res.items.todo, (l: TodoItem, r) => l.text.trim() === r.text && l.completed === r.completed && l.dueDate === r.due_date);
  pair('script', res.items.script, (l: Script, r) => sameText(l, r));
  // Linked scripts add themselves to a goal when they arrive in the CMS, so only the rest of its progress is the phone's own.
  state = {
    ...state,
    goals: state.goals.map(g => (g.remoteId ? g : { ...g, progressAdded: Math.max(0, g.currentProgress - state.scripts.filter(s => s.goalId === g.id && !s.remoteId).length) })),
  };
  return applyResponse(state, {}, res);
}

/** What is only on this phone. */
export function localOnly(state: AppState): Record<Kind, number> {
  return Object.fromEntries(KINDS.map(k => [k, listOf(state, k).filter(i => !i.remoteId).length])) as Record<Kind, number>;
}

/** Puts everything that is only on this phone in the queue for the next sync. */
export function queueLocalOnly(state: AppState): AppState {
  let next = state;
  for (const kind of KINDS) {
    for (const item of listOf(state, kind).filter(i => !i.remoteId)) next = track(next, kind, item.id, allFields(kind), kind === 'script' ? { match: true } : {});
  }
  return next;
}

/** Makes everything belong to the phone alone again. */
function detach(state: AppState): AppState {
  const strip = <T extends Item>(list: T[]) => list.map(i => (i.remoteId ? { ...i, remoteId: undefined } : i));
  return {
    ...state, account: null, pending: {},
    scripts: strip(state.scripts), folders: strip(state.folders), categories: strip(state.categories), todos: strip(state.todos),
    goals: strip(state.goals).map(g => ({ ...g, progressAdded: undefined })),
  };
}

/** `keep` leaves a copy of the CMS's items on the phone. The streak stays either way. */
export function signOutState(state: AppState, keep: boolean): AppState {
  if (keep) return detach(state);
  let next = state;
  for (const kind of [...KINDS].reverse()) {
    const synced = listOf(next, kind).filter(i => i.remoteId);
    next = { ...next, pending: {} };
    for (const item of synced) next = dropRemote(next, kind, item);
  }
  return detach(next);
}

// ── Older scripts ────────────────────────────────────────────────────────────

/** Adds a page of sleeping scripts; ones already here stay as they are. */
export function addOlder(state: AppState, scripts: RemoteScript[]): AppState {
  return scripts.filter(r => !state.scripts.some(s => s.remoteId === String(r.id))).reduce((s, r) => takeRemote(s, 'script', r, {}), state);
}

/** Sleeping scripts: how many there are in all, and how many of them are not on this phone. */
export function sleepingCounts(state: Pick<AppState, 'scripts' | 'account'>) {
  const here = state.scripts.filter(isSleeping);
  const missing = state.account ? Math.max(0, state.account.older - here.filter(s => s.remoteId).length) : 0;
  return { total: here.length + missing, missing };
}
