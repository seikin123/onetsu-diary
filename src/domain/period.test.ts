import { describe, expect, it } from 'vitest';
import { dayMs, deepFreeze, isoAt, makeEntry } from '../test/helpers/fixtures';
import { entriesInPeriod, resolvePeriod, resolveSheetPeriod } from './period';
import type { Entry, Period } from './types';

/** ローカル時刻を指定して記録を作る（monthIndex は 0 始まり） */
function entryAt(
  id: string,
  year: number,
  monthIndex: number,
  day: number,
  hour = 12,
  minute = 0,
  second = 0,
  ms = 0,
): Entry {
  return makeEntry({ id, at: isoAt(year, monthIndex, day, hour, minute, second, ms) });
}

describe('resolvePeriod（グラフの期間）', () => {
  it.each([{ days: 3 as const }, { days: 7 as const }])(
    '記録が 0 件なら、$days 日でも null を返す',
    ({ days }) => {
      expect(resolvePeriod([], days)).toBe(null);
    },
  );

  it('3 日を選ぶと、最後の記録の日を右端にした、ちょうど 3 日の区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 14, 32)];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('7 日を選ぶと、最後の記録の日を右端にした、ちょうど 7 日の区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 14, 32)];

    expect(resolvePeriod(entries, 7)).toEqual({
      startMs: dayMs(2026, 11, 18),
      endMs: dayMs(2026, 11, 25),
      days: 7,
    });
  });

  it('記録が時刻の順に並んでいなくても、at がいちばん新しい記録の日が右端になる', () => {
    const entries = [
      entryAt('middle', 2026, 11, 23, 9, 0),
      entryAt('latest', 2026, 11, 24, 7, 0),
      entryAt('oldest', 2026, 11, 20, 20, 0),
    ];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('記録が 1 日分しか無くても、手前の日を含めてちょうど 3 日にする', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 8, 0), entryAt('e2', 2026, 11, 24, 20, 0)];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it.each([
    { name: '23:59', hour: 23, minute: 59, second: 0, ms: 0 },
    { name: '23:59:59.999', hour: 23, minute: 59, second: 59, ms: 999 },
  ])('最後の記録が 12/24 の $name なら、右端は 12/24 になる', ({ hour, minute, second, ms }) => {
    const entries = [entryAt('e1', 2026, 11, 24, hour, minute, second, ms)];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('最後の記録が 12/25 の 0:00 ちょうどなら、右端は 12/25 になる', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 23, 59), entryAt('e2', 2026, 11, 25, 0, 0)];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 23),
      endMs: dayMs(2026, 11, 26),
      days: 3,
    });
  });

  it('年をまたぐ 3 日（12/30〜1/1）を返す', () => {
    const entries = [entryAt('e1', 2027, 0, 1, 9, 0)];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 30),
      endMs: dayMs(2027, 0, 2),
      days: 3,
    });
  });

  it('年をまたぐ 7 日（12/26〜1/1）を返す', () => {
    const entries = [entryAt('e1', 2027, 0, 1, 9, 0)];

    expect(resolvePeriod(entries, 7)).toEqual({
      startMs: dayMs(2026, 11, 26),
      endMs: dayMs(2027, 0, 2),
      days: 7,
    });
  });

  it('月をまたぐ 7 日（11/27〜12/3）を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 3, 9, 0)];

    expect(resolvePeriod(entries, 7)).toEqual({
      startMs: dayMs(2026, 10, 27),
      endMs: dayMs(2026, 11, 4),
      days: 7,
    });
  });

  it('体温の無い記録（症状だけ）も、最後の記録として数える', () => {
    const entries = [
      entryAt('temp', 2026, 11, 22, 9, 0),
      makeEntry({ id: 'symptom', at: isoAt(2026, 11, 24, 9, 0), tempTenths: null, symptoms: ['cough'] }),
    ];

    expect(resolvePeriod(entries, 3)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('渡した記録の並びを書き換えない', () => {
    const entries = deepFreeze([entryAt('late', 2026, 11, 24), entryAt('early', 2026, 11, 22)]);

    resolvePeriod(entries, 3);

    expect(entries.map((entry) => entry.id)).toEqual(['late', 'early']);
  });
});

describe('resolveSheetPeriod（1 枚の期間）', () => {
  it('記録が 0 件なら null を返す', () => {
    expect(resolveSheetPeriod([])).toBe(null);
  });

  it('記録が 1 日分だけなら、その 1 日だけの区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 8, 0), entryAt('e2', 2026, 11, 24, 20, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 24),
      endMs: dayMs(2026, 11, 25),
      days: 1,
    });
  });

  it('12/22 と 12/24 に記録があれば、間の記録が無い日も含めて 3 日の区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 8, 0), entryAt('e2', 2026, 11, 22, 20, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('最後の記録の 6 日前（7 日の左端）に記録があれば、7 日の区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 18, 0, 0), entryAt('e2', 2026, 11, 24, 8, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 18),
      endMs: dayMs(2026, 11, 25),
      days: 7,
    });
  });

  it('10 日つづけて記録があっても、最後の日までの 7 日に切る', () => {
    const entries = Array.from({ length: 10 }, (_, i) => entryAt(`e${i}`, 2026, 11, 15 + i, 9, 0));

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 18),
      endMs: dayMs(2026, 11, 25),
      days: 7,
    });
  });

  it('7 日より前（12/17 の 23:59）の記録は数えず、7 日の中で最初に記録がある日から始める', () => {
    const entries = [
      entryAt('outside', 2026, 11, 17, 23, 59),
      entryAt('first', 2026, 11, 21, 9, 0),
      entryAt('last', 2026, 11, 24, 9, 0),
    ];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 21),
      endMs: dayMs(2026, 11, 25),
      days: 4,
    });
  });

  it('7 日より前にしか古い記録が無ければ、最後の記録の 1 日だけの区間を返す', () => {
    const entries = [entryAt('old', 2026, 11, 10, 9, 0), entryAt('last', 2026, 11, 24, 9, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 24),
      endMs: dayMs(2026, 11, 25),
      days: 1,
    });
  });

  it('12/24 の 23:59 と 12/25 の 0:00 の記録は別の日として数え、2 日の区間を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 24, 23, 59), entryAt('e2', 2026, 11, 25, 0, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 24),
      endMs: dayMs(2026, 11, 26),
      days: 2,
    });
  });

  it('年をまたぐ区間（12/30〜1/2 の 4 日）を返す', () => {
    const entries = [entryAt('e1', 2026, 11, 30, 21, 0), entryAt('e2', 2027, 0, 2, 7, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 30),
      endMs: dayMs(2027, 0, 3),
      days: 4,
    });
  });

  it('月をまたぐ区間（11/29〜12/1 の 3 日）を返す', () => {
    const entries = [entryAt('e1', 2026, 10, 29, 21, 0), entryAt('e2', 2026, 11, 1, 7, 0)];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 10, 29),
      endMs: dayMs(2026, 11, 2),
      days: 3,
    });
  });

  it('記録が時刻の順に並んでいなくても、同じ区間を返す', () => {
    const entries = [
      entryAt('middle', 2026, 11, 23, 9, 0),
      entryAt('last', 2026, 11, 24, 9, 0),
      entryAt('first', 2026, 11, 22, 9, 0),
    ];

    expect(resolveSheetPeriod(entries)).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('渡した記録の並びを書き換えない', () => {
    const entries = deepFreeze([entryAt('late', 2026, 11, 24), entryAt('early', 2026, 11, 22)]);

    resolveSheetPeriod(entries);

    expect(entries.map((entry) => entry.id)).toEqual(['late', 'early']);
  });
});

describe('entriesInPeriod（期間の中の記録）', () => {
  /** 12/22 0:00 から 12/25 0:00 の手前まで（3 日） */
  const period: Period = { startMs: dayMs(2026, 11, 22), endMs: dayMs(2026, 11, 25), days: 3 };

  it('startMs ちょうどの記録は入り、その 1 ミリ秒前の記録は入らない', () => {
    const justBefore = entryAt('just-before', 2026, 11, 21, 23, 59, 59, 999);
    const atStart = entryAt('at-start', 2026, 11, 22, 0, 0, 0, 0);

    expect(entriesInPeriod([justBefore, atStart], period)).toEqual([atStart]);
  });

  it('endMs の 1 ミリ秒前の記録は入り、endMs ちょうどの記録は入らない', () => {
    const lastMoment = entryAt('last-moment', 2026, 11, 24, 23, 59, 59, 999);
    const atEnd = entryAt('at-end', 2026, 11, 25, 0, 0, 0, 0);

    expect(entriesInPeriod([atEnd, lastMoment], period)).toEqual([lastMoment]);
  });

  it('期間の中の記録を、時刻の昇順で返す', () => {
    const late = entryAt('late', 2026, 11, 24, 20, 0);
    const before = entryAt('before', 2026, 11, 20, 9, 0);
    const early = entryAt('early', 2026, 11, 22, 7, 0);
    const after = entryAt('after', 2026, 11, 26, 9, 0);
    const middle = entryAt('middle', 2026, 11, 23, 12, 0);

    expect(entriesInPeriod([late, before, early, after, middle], period)).toEqual([early, middle, late]);
  });

  it('同じ時刻の記録は、元の並び順のまま返す', () => {
    const later = entryAt('z-later', 2026, 11, 23, 13, 0);
    const tieB = makeEntry({ id: 'b', at: isoAt(2026, 11, 23, 12, 0), tempTenths: 380 });
    const tieA = makeEntry({ id: 'a', at: isoAt(2026, 11, 23, 12, 0), tempTenths: 381 });
    const tieC = makeEntry({ id: 'c', at: isoAt(2026, 11, 23, 12, 0), tempTenths: 382 });

    expect(entriesInPeriod([later, tieB, tieA, tieC], period)).toEqual([tieB, tieA, tieC, later]);
  });

  it('期間の中に記録が無ければ、空の配列を返す', () => {
    const before = entryAt('before', 2026, 11, 20, 9, 0);
    const after = entryAt('after', 2026, 11, 26, 9, 0);

    expect(entriesInPeriod([before, after], period)).toEqual([]);
  });

  it('記録が 0 件なら、空の配列を返す', () => {
    expect(entriesInPeriod([], period)).toEqual([]);
  });

  it('渡した記録の並びを書き換えない', () => {
    const entries = deepFreeze([entryAt('late', 2026, 11, 24), entryAt('early', 2026, 11, 22)]);

    entriesInPeriod(entries, period);

    expect(entries.map((entry) => entry.id)).toEqual(['late', 'early']);
  });
});
