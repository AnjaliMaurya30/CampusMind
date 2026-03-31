const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toDateKey(input: Date): string {
  return input.toISOString().slice(0, 10);
}

export function fromDateKey(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function daysBetween(a: string, b: string): number {
  const first = fromDateKey(a).getTime();
  const second = fromDateKey(b).getTime();
  return Math.round((second - first) / MS_PER_DAY);
}

export function startOfWeekMonday(input: Date): Date {
  const d = new Date(input);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekDateKeys(weekStart?: string): string[] {
  const start = weekStart
    ? fromDateKey(weekStart)
    : startOfWeekMonday(new Date());

  return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(start, index)));
}

export function isSameWeek(dateKey: string, weekStart?: string): boolean {
  const week = new Set(getWeekDateKeys(weekStart));
  return week.has(dateKey);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function getWeekLabel(weekStart?: string): string {
  const keys = getWeekDateKeys(weekStart);
  return `${keys[0]} to ${keys[6]}`;
}

