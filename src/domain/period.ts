import { addDays, startOfLocalDay } from './datetime';
import { sortEntriesByTime } from './entry';
import { SHEET_MAX_DAYS } from './limits';
import type { Entry, Period } from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 最後の記録（at が最大）がある日の、ローカル 0 時。記録が無ければ null */
function lastEntryDay(entries: Entry[]): Date | null {
  if (entries.length === 0) {
    return null;
  }
  const lastMs = entries.reduce((max, e) => Math.max(max, Date.parse(e.at)), -Infinity);
  return startOfLocalDay(new Date(lastMs));
}

/** firstDay から lastDay までの連続した暦日の区間を作る（どちらもローカル 0 時、両端を含む） */
function periodBetween(firstDay: Date, lastDay: Date): Period {
  // 夏時間で 1 日が 23〜25 時間になっても日数がずれないように、四捨五入する
  const days = Math.round((lastDay.getTime() - firstDay.getTime()) / MS_PER_DAY) + 1;
  return { startMs: firstDay.getTime(), endMs: addDays(lastDay, 1).getTime(), days };
}

/** グラフ用。最後の記録（at が最大）の日を右端に、ちょうど days 日。記録が無ければ null */
export function resolvePeriod(entries: Entry[], days: 3 | 7): Period | null {
  const lastDay = lastEntryDay(entries);
  if (lastDay === null) {
    return null;
  }
  return periodBetween(addDays(lastDay, -(days - 1)), lastDay);
}

/** 1 枚用。最後の記録の日を右端に最大 7 日。その 7 日の中で、最初に記録がある日から始める。記録が無ければ null */
export function resolveSheetPeriod(entries: Entry[]): Period | null {
  const lastDay = lastEntryDay(entries);
  if (lastDay === null) {
    return null;
  }
  const windowStartMs = addDays(lastDay, -(SHEET_MAX_DAYS - 1)).getTime();
  const firstMs = entries.reduce((min, e) => {
    const ms = Date.parse(e.at);
    return ms >= windowStartMs ? Math.min(min, ms) : min;
  }, Infinity);
  return periodBetween(startOfLocalDay(new Date(firstMs)), lastDay);
}

/** startMs <= at < endMs の記録を、時刻の昇順（同時刻は元の並び順）で返す */
export function entriesInPeriod(entries: Entry[], period: Period): Entry[] {
  return sortEntriesByTime(
    entries.filter((e) => {
      const ms = Date.parse(e.at);
      return ms >= period.startMs && ms < period.endMs;
    }),
  );
}
