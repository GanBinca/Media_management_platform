export function toDateInputValue(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function toDateTimeInputValue(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

export function fromDateInput(value: string) {
  if (!value) return '';
  return new Date(`${value}T09:00:00`).toISOString();
}

export function fromDateTimeInput(value: string) {
  if (!value) return '';
  return new Date(value).toISOString();
}

export function formatDate(value: string, fallback = '未设置') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

export function formatDateTime(value: string, fallback = '未设置') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function isSameDay(a: string, b: Date) {
  if (!a) return false;
  const date = new Date(a);
  return (
    date.getFullYear() === b.getFullYear() &&
    date.getMonth() === b.getMonth() &&
    date.getDate() === b.getDate()
  );
}

export function daysBetween(value: string, compareTo = new Date()) {
  if (!value) return 0;
  const date = new Date(value);
  const ms = compareTo.getTime() - date.getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

export function isWithinNextDays(value: string, days: number) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const end = start + days * 24 * 60 * 60 * 1000;
  return date.getTime() >= start && date.getTime() <= end;
}

export function addDays(base: Date, days: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

export function dateKey(value: Date) {
  const y = value.getFullYear();
  const m = `${value.getMonth() + 1}`.padStart(2, '0');
  const d = `${value.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isoFromOffset(days: number, hour = 10, minute = 0) {
  const date = addDays(new Date(), days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}
