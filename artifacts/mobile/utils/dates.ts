/**
 * Deadlines are calendar days stored as YYYY-MM-DD in the user's own timezone.
 * Never go through toISOString() for these: it converts to UTC, which shifts the
 * day for anyone ahead of UTC (e.g. India).
 */
export function dayKey(date: Date = new Date()): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Local midnight of a YYYY-MM-DD day. Also accepts full ISO timestamps. */
export function parseDay(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Whole calendar days from today: 0 = today, negative = past. */
export function daysUntil(day: string, today: Date = new Date()): number {
  const target = parseDay(day);
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86400000);
}

/** Due today is not overdue; it becomes overdue tomorrow. */
export function isPastDue(day: string | null | undefined): boolean {
  return !!day && daysUntil(day) < 0;
}

export function dueLabel(day: string): string {
  const n = daysUntil(day);
  if (n < -1) return `${-n} days overdue`;
  if (n === -1) return '1 day overdue';
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return `Due in ${n} days`;
}
