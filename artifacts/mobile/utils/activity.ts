import type { Script } from '@/types';
import { addDays, dayKey } from './dates';

export interface DayActivity {
  /** Scripts created or rewritten that day. */
  writes: number;
  /** Scripts and tasks finished that day. */
  done: number;
}

export type ActivityLog = Record<string, DayActivity>;

export function bumpActivity(log: ActivityLog, change: Partial<DayActivity>, day = dayKey()): ActivityLog {
  const current = log[day] ?? { writes: 0, done: 0 };
  return {
    ...log,
    [day]: {
      writes: Math.max(0, current.writes + (change.writes ?? 0)),
      done: Math.max(0, current.done + (change.done ?? 0)),
    },
  };
}

/** First run: the best available history is each script's created and last-modified day. */
export function seedActivity(scripts: Script[]): ActivityLog {
  let log: ActivityLog = {};
  for (const s of scripts) {
    const days = new Set([dayKey(new Date(s.createdAt)), dayKey(new Date(s.modifiedAt))]);
    for (const day of days) log = bumpActivity(log, { writes: 1 }, day);
  }
  return log;
}

export function getStreak(log: ActivityLog, today: Date = new Date()): { current: number; best: number; wroteToday: boolean } {
  const wrote = (d: Date) => (log[dayKey(d)]?.writes ?? 0) > 0;
  const wroteToday = wrote(today);

  // A streak is still alive until the end of today.
  let current = 0;
  for (let d = wroteToday ? today : addDays(today, -1); wrote(d); d = addDays(d, -1)) current++;

  let best = 0;
  for (const day of Object.keys(log)) {
    const [y, m, dd] = day.split('-').map(Number);
    let d = new Date(y, m - 1, dd);
    if (!wrote(d) || wrote(addDays(d, -1))) continue; // only count from the start of a run
    let run = 0;
    for (; wrote(d); d = addDays(d, 1)) run++;
    best = Math.max(best, run);
  }
  return { current, best, wroteToday };
}

export function lastSevenDays(log: ActivityLog, today: Date = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, key: dayKey(date), ...(log[dayKey(date)] ?? { writes: 0, done: 0 }) };
  });
}
