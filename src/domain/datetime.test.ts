import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatDateTime,
  formatDayLabel,
  formatFileDate,
  formatFullDate,
  formatTime,
  fromDatetimeLocalValue,
  startOfLocalDay,
  toDatetimeLocalValue,
} from './datetime';

describe('startOfLocalDay（その日のローカル 0 時）', () => {
  it.each([
    { name: '日中の時刻', input: new Date(2026, 11, 24, 14, 32, 15, 123) },
    { name: 'ちょうど 0 時', input: new Date(2026, 11, 24, 0, 0, 0, 0) },
    { name: '日付が変わる 1 ミリ秒前', input: new Date(2026, 11, 24, 23, 59, 59, 999) },
  ])('$name を渡すと、同じ日の 0:00:00.000 を返す', ({ input }) => {
    expect(startOfLocalDay(input).getTime()).toBe(new Date(2026, 11, 24, 0, 0, 0, 0).getTime());
  });

  it('0 時ちょうどは、前の日ではなくその日になる', () => {
    expect(startOfLocalDay(new Date(2026, 11, 25, 0, 0, 0, 0)).getTime()).toBe(
      new Date(2026, 11, 25).getTime(),
    );
  });

  it('渡した Date を書き換えない', () => {
    const input = new Date(2026, 11, 24, 14, 32, 15, 123);

    startOfLocalDay(input);

    expect(input.getTime()).toBe(new Date(2026, 11, 24, 14, 32, 15, 123).getTime());
  });
});

describe('addDays（暦日で n 日ずらす）', () => {
  it.each([
    { name: '1 日後', from: new Date(2026, 11, 24, 14, 32), n: 1, to: new Date(2026, 11, 25, 14, 32) },
    { name: '1 日前', from: new Date(2026, 11, 24, 14, 32), n: -1, to: new Date(2026, 11, 23, 14, 32) },
    { name: '0 日', from: new Date(2026, 11, 24, 14, 32), n: 0, to: new Date(2026, 11, 24, 14, 32) },
    { name: '7 日後', from: new Date(2026, 11, 24, 14, 32), n: 7, to: new Date(2026, 11, 31, 14, 32) },
    { name: '6 日前', from: new Date(2026, 11, 24, 0, 0), n: -6, to: new Date(2026, 11, 18, 0, 0) },
    { name: '年をまたいで 1 日後', from: new Date(2026, 11, 31, 14, 32), n: 1, to: new Date(2027, 0, 1, 14, 32) },
    { name: '年をまたいで 1 日前', from: new Date(2027, 0, 1, 9, 5), n: -1, to: new Date(2026, 11, 31, 9, 5) },
    { name: '月をまたいで 3 日前', from: new Date(2026, 11, 2, 9, 5), n: -3, to: new Date(2026, 10, 29, 9, 5) },
    { name: 'うるう年の 2/28 の 1 日後', from: new Date(2028, 1, 28, 9, 5), n: 1, to: new Date(2028, 1, 29, 9, 5) },
    { name: '平年の 2/28 の 1 日後', from: new Date(2027, 1, 28, 9, 5), n: 1, to: new Date(2027, 2, 1, 9, 5) },
  ])('$name は、時刻を保ったまま日付だけがずれる', ({ from, n, to }) => {
    expect(addDays(from, n).getTime()).toBe(to.getTime());
  });

  it('秒とミリ秒も保つ', () => {
    const result = addDays(new Date(2026, 11, 24, 23, 59, 58, 987), 2);

    expect(result.getTime()).toBe(new Date(2026, 11, 26, 23, 59, 58, 987).getTime());
  });

  it('渡した Date を書き換えない', () => {
    const input = new Date(2026, 11, 24, 14, 32);

    addDays(input, 3);

    expect(input.getTime()).toBe(new Date(2026, 11, 24, 14, 32).getTime());
  });
});

describe('formatTime（24 時間、2 桁ずつ）', () => {
  it.each([
    { input: new Date(2026, 11, 24, 14, 32), text: '14:32' },
    { input: new Date(2026, 11, 24, 9, 5), text: '09:05' },
    { input: new Date(2026, 11, 24, 0, 0), text: '00:00' },
    { input: new Date(2026, 11, 24, 23, 59), text: '23:59' },
    { input: new Date(2026, 11, 24, 12, 0), text: '12:00' },
  ])('「$text」の時刻を、その形で返す', ({ input, text }) => {
    expect(formatTime(input)).toBe(text);
  });

  it('秒は切り捨てて、分までを返す', () => {
    expect(formatTime(new Date(2026, 11, 24, 14, 32, 59, 999))).toBe('14:32');
  });
});

describe('formatDayLabel（月/日(曜日)）', () => {
  it.each([
    { input: new Date(2026, 11, 20), text: '12/20(日)' },
    { input: new Date(2026, 11, 21), text: '12/21(月)' },
    { input: new Date(2026, 11, 22), text: '12/22(火)' },
    { input: new Date(2026, 11, 23), text: '12/23(水)' },
    { input: new Date(2026, 11, 24), text: '12/24(木)' },
    { input: new Date(2026, 11, 25), text: '12/25(金)' },
    { input: new Date(2026, 11, 26), text: '12/26(土)' },
  ])('曜日を 日月火水木金土 で付けて「$text」を返す', ({ input, text }) => {
    expect(formatDayLabel(input)).toBe(text);
  });

  it('月と日を 0 で埋めない', () => {
    expect(formatDayLabel(new Date(2027, 0, 5))).toBe('1/5(火)');
  });

  it('時刻が付いていても、その日のラベルを返す', () => {
    expect(formatDayLabel(new Date(2026, 11, 24, 23, 59))).toBe('12/24(木)');
  });

  it('withYear が true なら、先頭に年を付ける', () => {
    expect(formatDayLabel(new Date(2026, 11, 24), true)).toBe('2026/12/24(木)');
  });

  it('withYear が true でも、月と日を 0 で埋めない', () => {
    expect(formatDayLabel(new Date(2027, 0, 5), true)).toBe('2027/1/5(火)');
  });

  it('withYear が false なら、年を付けない', () => {
    expect(formatDayLabel(new Date(2026, 11, 24), false)).toBe('12/24(木)');
  });
});

describe('formatDateTime（月/日(曜日) 時:分）', () => {
  it.each([
    { input: new Date(2026, 11, 24, 14, 32), text: '12/24(木) 14:32' },
    { input: new Date(2026, 11, 23, 14, 20), text: '12/23(水) 14:20' },
    { input: new Date(2027, 0, 5, 9, 5), text: '1/5(火) 09:05' },
    { input: new Date(2026, 11, 24, 0, 0), text: '12/24(木) 00:00' },
  ])('「$text」を返す（日付と時刻の間は半角スペース 1 つ）', ({ input, text }) => {
    expect(formatDateTime(input)).toBe(text);
  });
});

describe('formatFullDate（年 月 日(曜日)）', () => {
  it('withYear を省くと、年を付ける', () => {
    expect(formatFullDate(new Date(2026, 11, 24))).toBe('2026 年 12 月 24 日(木)');
  });

  it('withYear が true なら、年を付ける', () => {
    expect(formatFullDate(new Date(2026, 11, 24), true)).toBe('2026 年 12 月 24 日(木)');
  });

  it('withYear が false なら、月から始める', () => {
    expect(formatFullDate(new Date(2026, 11, 24), false)).toBe('12 月 24 日(木)');
  });

  it('月と日を 0 で埋めない（年あり）', () => {
    expect(formatFullDate(new Date(2027, 0, 5))).toBe('2027 年 1 月 5 日(火)');
  });

  it('月と日を 0 で埋めない（年なし）', () => {
    expect(formatFullDate(new Date(2027, 0, 5), false)).toBe('1 月 5 日(火)');
  });
});

describe('toDatetimeLocalValue（datetime-local の欄に入れる形）', () => {
  it.each([
    { input: new Date(2026, 11, 24, 14, 32), text: '2026-12-24T14:32' },
    { input: new Date(2027, 0, 5, 9, 5), text: '2027-01-05T09:05' },
    { input: new Date(2026, 11, 24, 0, 0), text: '2026-12-24T00:00' },
    { input: new Date(2026, 11, 24, 23, 59), text: '2026-12-24T23:59' },
  ])('ローカルの時刻を「$text」の形で返す', ({ input, text }) => {
    expect(toDatetimeLocalValue(input)).toBe(text);
  });

  it('秒とミリ秒は落として、分までを返す', () => {
    expect(toDatetimeLocalValue(new Date(2026, 11, 24, 14, 32, 59, 999))).toBe('2026-12-24T14:32');
  });
});

describe('fromDatetimeLocalValue（datetime-local の欄の値を読む）', () => {
  it.each([
    { text: '2026-12-24T14:32', date: new Date(2026, 11, 24, 14, 32) },
    { text: '2027-01-05T09:05', date: new Date(2027, 0, 5, 9, 5) },
    { text: '2026-12-24T00:00', date: new Date(2026, 11, 24, 0, 0) },
    { text: '2026-12-24T23:59', date: new Date(2026, 11, 24, 23, 59) },
  ])('「$text」を、ローカルの時刻として読む', ({ text, date }) => {
    expect(fromDatetimeLocalValue(text)).toEqual(date);
  });

  it.each([
    { name: '空文字', text: '' },
    { name: '日付でない文字', text: 'abc' },
    { name: '13 月', text: '2026-13-01T10:00' },
    { name: '25 時', text: '2026-12-24T25:00' },
  ])('$name「$text」は読めないので null を返す', ({ text }) => {
    expect(fromDatetimeLocalValue(text)).toBe(null);
  });

  it('toDatetimeLocalValue で作った値を読むと、分までが同じ時刻に戻る', () => {
    const original = new Date(2026, 11, 24, 14, 32, 45, 678);

    const restored = fromDatetimeLocalValue(toDatetimeLocalValue(original));

    expect(restored).toEqual(new Date(2026, 11, 24, 14, 32, 0, 0));
  });
});

describe('formatFileDate（ファイル名に入れる日付）', () => {
  it.each([
    { input: new Date(2026, 11, 24, 14, 32), text: '2026-12-24' },
    { input: new Date(2027, 0, 5, 9, 5), text: '2027-01-05' },
    { input: new Date(2026, 9, 10), text: '2026-10-10' },
  ])('月と日を 2 桁にして「$text」を返す', ({ input, text }) => {
    expect(formatFileDate(input)).toBe(text);
  });

  it('UTC では前の日になる時刻（0:30）でも、ローカルの日付を返す', () => {
    expect(formatFileDate(new Date(2026, 11, 24, 0, 30))).toBe('2026-12-24');
  });

  it('日付が変わる直前（23:59）でも、ローカルの日付を返す', () => {
    expect(formatFileDate(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  });
});
