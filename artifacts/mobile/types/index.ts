export type ScriptStatus = 'not_started' | 'in_progress' | 'completed';

/** Set once an item is in the CMS account. The phone's own `id` never changes. */
interface Synced {
  remoteId?: string;
}

export interface Category extends Synced {
  id: string;
  name: string;
  color: string;
}

export interface Folder extends Synced {
  id: string;
  name: string;
  color: string;
  description: string;
  createdAt: string;
}

export interface Script extends Synced {
  id: string;
  title: string;
  notes: string;
  reference: string;
  status: ScriptStatus;
  categoryIds: string[];
  goalId?: string;
  folderId?: string;
  deadline: string | null; // YYYY-MM-DD
  createdAt: string;
  modifiedAt: string;
}

export interface Goal extends Synced {
  id: string;
  title: string;
  targetValue: number;
  currentProgress: number;
  deadline: string | null;
  completed: boolean;
  createdAt: string;
  /** Everything ever added by hand on this phone; the CMS adds only what is new since the last sync. */
  progressAdded?: number;
}

export interface TodoItem extends Synced {
  id: string;
  text: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null; // YYYY-MM-DD
  createdAt: string;
}
