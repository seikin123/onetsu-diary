const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** 数を、足りない桁を 0 で埋めた文字列にする */
function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

/** その日のローカル 0:00:00.000 */
export function startOfLocalDay(d: Date): Date {
  const result = new Date(d.getTime());
  result.setHours(0, 0, 0, 0);
  return result;
}

/** 暦日で n 日ずらす（時刻は保つ）。24 時間の足し算にはしない */
export function addDays(d: Date, n: number): Date {
  const result = new Date(d.getTime());
  result.setDate(result.getDate() + n);
  return result;
}

/** "14:32"（24 時間、2 桁ずつ） */
export function formatTime(d: Date): string {
  return `${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}`;
}

/** "12/24(木)"。withYear なら "2026/12/24(木)"。月・日は 0 埋めしない */
export function formatDayLabel(d: Date, withYear = false): string {
  const label = `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_LABELS[d.getDay()]})`;
  return withYear ? `${d.getFullYear()}/${label}` : label;
}

/** "12/24(木) 14:32" */
export function formatDateTime(d: Date): string {
  return `${formatDayLabel(d)} ${formatTime(d)}`;
}

/** 既定（withYear = true）は "2026 年 12 月 24 日(木)"。false なら "12 月 24 日(木)" */
export function formatFullDate(d: Date, withYear = true): string {
  const label = `${d.getMonth() + 1} 月 ${d.getDate()} 日(${WEEKDAY_LABELS[d.getDay()]})`;
  return withYear ? `${d.getFullYear()} 年 ${label}` : label;
}

/** "2026-12-24"（ローカルの日付、月日は 2 桁）。ファイル名に使う */
export function formatFileDate(d: Date): string {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
}

/** "2026-12-24T14:32"（<input type="datetime-local"> の value 用。ローカル時刻） */
export function toDatetimeLocalValue(d: Date): string {
  return `${formatFileDate(d)}T${formatTime(d)}`;
}

const DATETIME_LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

/**
 * <input type="datetime-local"> の value（"2026-12-24T14:32"。秒つきも可）をローカル時刻として読む。
 * 形が違う、または無い日時（2 月 30 日、25 時など）は null。
 */
export function fromDatetimeLocalValue(v: string): Date | null {
  const match = DATETIME_LOCAL_PATTERN.exec(v);
  if (!match) {
    return null;
  }
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  const second = Number(match[6] ?? '0');
  const millisecond = Number((match[7] ?? '0').padEnd(3, '0'));
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const result = new Date(year, month - 1, day, hour, minute, second, millisecond);
  // 無い日付は Date が繰り上げてしまうので、年月日が元のままかで見分ける
  const isSameDate = result.getFullYear() === year && result.getMonth() === month - 1 && result.getDate() === day;
  return isSameDate ? result : null;
}
