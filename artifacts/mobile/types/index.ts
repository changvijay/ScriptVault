export type ScriptStatus = 'not_started' | 'in_progress' | 'completed';

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface Script {
  id: string;
  title: string;
  notes: string;
  reference: string;
  status: ScriptStatus;
  categoryIds: string[];
  goalId?: string;
  deadline: string | null; // YYYY-MM-DD
  createdAt: string;
  modifiedAt: string;
}

export interface Goal {
  id: string;
  title: string;
  targetValue: number;
  currentProgress: number;
  deadline: string | null;
  completed: boolean;
  createdAt: string;
}

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null; // YYYY-MM-DD
  createdAt: string;
}
