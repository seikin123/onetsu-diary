import { describe, expect, it } from 'vitest';
import { dayMs, deepFreeze, isoAt, makeEntry } from '../test/helpers/fixtures';
import type { Entry, Period } from '../domain/types';
import { DEFAULT_CHART_MARGINS, buildChartModel } from './model';

/** 画面のグラフの大きさ（ChartSvg の viewBox と同じ） */
const SIZE = { width: 300, height: 196 };

/** 12/22(火) 0:00 から 12/25(金) 0:00 の手前まで（3 日） */
const PERIOD_3: Period = { startMs: dayMs(2026, 11, 22), endMs: dayMs(2026, 11, 25), days: 3 };
/** 12/18(金) 0:00 から 12/25(金) 0:00 の手前まで（7 日） */
const PERIOD_7: Period = { startMs: dayMs(2026, 11, 18), endMs: dayMs(2026, 11, 25), days: 7 };
/** 12/24(木) の 1 日だけ */
const PERIOD_1: Period = { startMs: dayMs(2026, 11, 24), endMs: dayMs(2026, 11, 25), days: 1 };
/** 年をまたぐ 3 日（12/30(水)〜1/1(金)） */
const PERIOD_NEW_YEAR: Period = { startMs: dayMs(2026, 11, 30), endMs: dayMs(2027, 0, 2), days: 3 };

/** ローカル時刻と体温を指定して記録を作る */
function tempAt(id: string, day: number, hour: number, minute: number, tempTenths: number): Entry {
  return makeEntry({ id, at: isoAt(2026, 11, day, hour, minute), tempTenths });
}

/** 数の並びを、本数をそろえたうえで 1 つずつ toBeCloseTo で比べる */
function expectCloseList(actual: number[], expected: number[]): void {
  expect(actual.length).toBe(expected.length);
  expected.forEach((value, index) => {
    expect(actual[index]).toBeCloseTo(value, 6);
  });
}

describe('DEFAULT_CHART_MARGINS', () => {
  it('既定の余白は 上 14・右 12・下 28・左 36', () => {
    expect(DEFAULT_CHART_MARGINS).toEqual({ top: 14, right: 12, bottom: 28, left: 36 });
  });
});

describe('buildChartModel（plot: 描く範囲）', () => {
  it('300×196 と既定の余白なら、plot は 左 36・上 14・右 288・下 168 になる', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expect(model.plot).toEqual({ left: 36, top: 14, right: 288, bottom: 168 });
  });

  it('余白を省いたときと、DEFAULT_CHART_MARGINS を渡したときで、同じ結果になる', () => {
    const entries = [tempAt('e1', 24, 12, 0, 385)];

    expect(buildChartModel(entries, PERIOD_3, SIZE)).toEqual(
      buildChartModel(entries, PERIOD_3, SIZE, { top: 14, right: 12, bottom: 28, left: 36 }),
    );
  });

  it('420×594 と 1 枚用の余白を渡すと、plot は 左 48・上 80・右 396・下 290 になる', () => {
    const model = buildChartModel([], PERIOD_3, { width: 420, height: 594 }, { top: 80, right: 24, bottom: 304, left: 48 });

    expect(model.plot).toEqual({ left: 48, top: 80, right: 396, bottom: 290 });
  });
});

describe('buildChartModel（points: 体温の点）', () => {
  it('3 日の期間で、3 日目の 12:00・38.5℃ の点は x = 246、y = 91 になる', () => {
    const model = buildChartModel([tempAt('e1', 24, 12, 0, 385)], PERIOD_3, SIZE);

    expect(model.points.map((point) => point.entryId)).toEqual(['e1']);
    expect(model.points[0].x).toBeCloseTo(246, 6);
    expect(model.points[0].y).toBeCloseTo(91, 6);
  });

  it('点は、記録の id・体温（10 倍の整数）・時刻のミリ秒を持つ', () => {
    const model = buildChartModel([tempAt('e1', 24, 12, 0, 385)], PERIOD_3, SIZE);

    expect(model.points.map(({ entryId, tempTenths, atMs }) => ({ entryId, tempTenths, atMs }))).toEqual([
      { entryId: 'e1', tempTenths: 385, atMs: new Date(2026, 11, 24, 12, 0).getTime() },
    ]);
  });

  it.each([
    { name: '35.0℃ は plot の下の端', tempTenths: 350, y: 168 },
    { name: '42.0℃ は plot の上の端', tempTenths: 420, y: 14 },
    { name: '36.0℃ は下から 1 目盛り', tempTenths: 360, y: 146 },
    { name: '37.2℃', tempTenths: 372, y: 119.6 },
    { name: '40.1℃', tempTenths: 401, y: 55.8 },
  ])('$name（y = $y）になる', ({ tempTenths, y }) => {
    const model = buildChartModel([tempAt('e1', 23, 9, 0, tempTenths)], PERIOD_3, SIZE);

    expectCloseList(
      model.points.map((point) => point.y),
      [y],
    );
  });

  it.each([
    { name: '期間の始まり（1 日目の 0:00）は plot の左の端', at: isoAt(2026, 11, 22, 0, 0), x: 36 },
    { name: '1 日目の 12:00', at: isoAt(2026, 11, 22, 12, 0), x: 78 },
    { name: '2 日目の 0:00（日の区切り）', at: isoAt(2026, 11, 23, 0, 0), x: 120 },
    { name: '2 日目の 18:00', at: isoAt(2026, 11, 23, 18, 0), x: 183 },
    { name: '3 日目の 6:00', at: isoAt(2026, 11, 24, 6, 0), x: 225 },
    { name: '期間の終わりの 1 ミリ秒前は、ほぼ plot の右の端', at: isoAt(2026, 11, 24, 23, 59, 59, 999), x: 288 },
  ])('$name（x = $x）になる', ({ at, x }) => {
    const model = buildChartModel([makeEntry({ id: 'e1', at, tempTenths: 385 })], PERIOD_3, SIZE);

    expect(model.points.map((point) => point.entryId)).toEqual(['e1']);
    expect(model.points[0].x).toBeCloseTo(x, 4);
  });

  it('7 日の期間では、7 日目の 12:00 の点は x = 270 になる', () => {
    const model = buildChartModel([tempAt('e1', 24, 12, 0, 385)], PERIOD_7, SIZE);

    expectCloseList(
      model.points.map((point) => point.x),
      [270],
    );
  });

  it('点を、渡した並びに関係なく、時刻の昇順で返す', () => {
    const entries = [
      tempAt('late', 24, 20, 0, 390),
      tempAt('early', 22, 7, 0, 372),
      tempAt('middle', 23, 12, 0, 385),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expect(model.points.map((point) => point.entryId)).toEqual(['early', 'middle', 'late']);
  });

  it('体温の無い記録（解熱剤だけ・症状だけ）は点にしない', () => {
    const entries = [
      tempAt('temp', 23, 12, 0, 385),
      makeEntry({ id: 'med', at: isoAt(2026, 11, 23, 13, 0), tempTenths: null, antipyretic: 'oral' }),
      makeEntry({ id: 'symptom', at: isoAt(2026, 11, 23, 14, 0), tempTenths: null, symptoms: ['cough'] }),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expect(model.points.map((point) => point.entryId)).toEqual(['temp']);
  });

  it('期間の外の記録（始まりの 1 ミリ秒前と、終わりちょうど）は点にしない', () => {
    const entries = [
      makeEntry({ id: 'just-before', at: isoAt(2026, 11, 21, 23, 59, 59, 999), tempTenths: 380 }),
      makeEntry({ id: 'at-start', at: isoAt(2026, 11, 22, 0, 0), tempTenths: 381 }),
      makeEntry({ id: 'last-moment', at: isoAt(2026, 11, 24, 23, 59, 59, 999), tempTenths: 382 }),
      makeEntry({ id: 'at-end', at: isoAt(2026, 11, 25, 0, 0), tempTenths: 383 }),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expect(model.points.map((point) => point.entryId)).toEqual(['at-start', 'last-moment']);
  });

  it('記録が 0 件なら、点も解熱剤の線も 0 本になる', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expect({ points: model.points, medLines: model.medLines }).toEqual({ points: [], medLines: [] });
  });

  it('1 枚用の大きさと余白では、3 日目の 12:00・38.5℃ の点は x = 338、y = 185 になる', () => {
    const model = buildChartModel(
      [tempAt('e1', 24, 12, 0, 385)],
      PERIOD_3,
      { width: 420, height: 594 },
      { top: 80, right: 24, bottom: 304, left: 48 },
    );

    expect(model.points.map((point) => point.entryId)).toEqual(['e1']);
    expect(model.points[0].x).toBeCloseTo(338, 6);
    expect(model.points[0].y).toBeCloseTo(185, 6);
  });
});

describe('buildChartModel（medLines: 解熱剤の線）', () => {
  it('解熱剤のある記録を、種類を付けて、時刻の昇順で返す', () => {
    const entries = [
      makeEntry({ id: 'supp', at: isoAt(2026, 11, 23, 18, 0), tempTenths: null, antipyretic: 'suppository' }),
      tempAt('temp-only', 23, 9, 0, 385),
      makeEntry({ id: 'oral', at: isoAt(2026, 11, 22, 12, 0), tempTenths: null, antipyretic: 'oral' }),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expect(model.medLines.map(({ entryId, route }) => ({ entryId, route }))).toEqual([
      { entryId: 'oral', route: 'oral' },
      { entryId: 'supp', route: 'suppository' },
    ]);
  });

  it('線の x は、点と同じ式で決まる（1 日目の 12:00 は 78、2 日目の 18:00 は 183）', () => {
    const entries = [
      makeEntry({ id: 'oral', at: isoAt(2026, 11, 22, 12, 0), tempTenths: null, antipyretic: 'oral' }),
      makeEntry({ id: 'supp', at: isoAt(2026, 11, 23, 18, 0), tempTenths: null, antipyretic: 'suppository' }),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expectCloseList(
      model.medLines.map((line) => line.x),
      [78, 183],
    );
  });

  it('体温と解熱剤の両方がある記録は、点と線の両方になり、x が同じになる', () => {
    const both = makeEntry({ id: 'both', at: isoAt(2026, 11, 24, 6, 0), tempTenths: 392, antipyretic: 'oral' });

    const model = buildChartModel([both], PERIOD_3, SIZE);

    expect({
      pointIds: model.points.map((point) => point.entryId),
      lineIds: model.medLines.map((line) => line.entryId),
    }).toEqual({ pointIds: ['both'], lineIds: ['both'] });
    expect(model.points[0].x).toBeCloseTo(225, 6);
    expect(model.medLines[0].x).toBeCloseTo(225, 6);
  });

  it('期間の外の解熱剤の記録は線にしない', () => {
    const entries = [
      makeEntry({ id: 'before', at: isoAt(2026, 11, 21, 20, 0), tempTenths: null, antipyretic: 'oral' }),
      makeEntry({ id: 'inside', at: isoAt(2026, 11, 23, 20, 0), tempTenths: null, antipyretic: 'oral' }),
      makeEntry({ id: 'at-end', at: isoAt(2026, 11, 25, 0, 0), tempTenths: null, antipyretic: 'suppository' }),
    ];

    const model = buildChartModel(entries, PERIOD_3, SIZE);

    expect(model.medLines.map((line) => line.entryId)).toEqual(['inside']);
  });
});

describe('buildChartModel（yTicks: 縦の目盛り）', () => {
  it('35〜42℃ の 8 本を、℃ の昇順で返す', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expect(model.yTicks.map((tick) => tick.celsius)).toEqual([35, 36, 37, 38, 39, 40, 41, 42]);
  });

  it('目盛りの y は、35℃ が下の端（168）、42℃ が上の端（14）で、1℃ ごとに 22 ずつ上がる', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expectCloseList(
      model.yTicks.map((tick) => tick.y),
      [168, 146, 124, 102, 80, 58, 36, 14],
    );
  });

  it('記録があっても無くても、同じ目盛りを返す', () => {
    const withEntries = buildChartModel([tempAt('e1', 24, 12, 0, 419)], PERIOD_3, SIZE);
    const withoutEntries = buildChartModel([], PERIOD_3, SIZE);

    expect(withEntries.yTicks).toEqual(withoutEntries.yTicks);
  });
});

describe('buildChartModel（days: 日の帯）', () => {
  it('3 日の期間なら、3 本の帯を、日の順で、日付のラベルを付けて返す', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expect(model.days.map(({ startMs, label }) => ({ startMs, label }))).toEqual([
      { startMs: dayMs(2026, 11, 22), label: '12/22(火)' },
      { startMs: dayMs(2026, 11, 23), label: '12/23(水)' },
      { startMs: dayMs(2026, 11, 24), label: '12/24(木)' },
    ]);
  });

  it('3 日の帯は、plot の幅（252）を 3 等分した位置になる', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expectCloseList(
      model.days.map((day) => day.startX),
      [36, 120, 204],
    );
    expectCloseList(
      model.days.map((day) => day.endX),
      [120, 204, 288],
    );
    expectCloseList(
      model.days.map((day) => day.centerX),
      [78, 162, 246],
    );
  });

  it('7 日の期間なら、7 本の帯を、日の順で、日付のラベルを付けて返す', () => {
    const model = buildChartModel([], PERIOD_7, SIZE);

    expect(model.days.map(({ startMs, label }) => ({ startMs, label }))).toEqual([
      { startMs: dayMs(2026, 11, 18), label: '12/18(金)' },
      { startMs: dayMs(2026, 11, 19), label: '12/19(土)' },
      { startMs: dayMs(2026, 11, 20), label: '12/20(日)' },
      { startMs: dayMs(2026, 11, 21), label: '12/21(月)' },
      { startMs: dayMs(2026, 11, 22), label: '12/22(火)' },
      { startMs: dayMs(2026, 11, 23), label: '12/23(水)' },
      { startMs: dayMs(2026, 11, 24), label: '12/24(木)' },
    ]);
  });

  it('7 日の帯は、plot の幅（252）を 7 等分した位置（幅 36）になる', () => {
    const model = buildChartModel([], PERIOD_7, SIZE);

    expectCloseList(
      model.days.map((day) => day.startX),
      [36, 72, 108, 144, 180, 216, 252],
    );
    expectCloseList(
      model.days.map((day) => day.endX),
      [72, 108, 144, 180, 216, 252, 288],
    );
    expectCloseList(
      model.days.map((day) => day.centerX),
      [54, 90, 126, 162, 198, 234, 270],
    );
  });

  it('1 日の期間なら、plot の幅いっぱいの帯 1 本を返す', () => {
    const model = buildChartModel([], PERIOD_1, SIZE);

    expect(model.days.map(({ startMs, label }) => ({ startMs, label }))).toEqual([
      { startMs: dayMs(2026, 11, 24), label: '12/24(木)' },
    ]);
    expectCloseList(
      model.days.flatMap((day) => [day.startX, day.centerX, day.endX]),
      [36, 162, 288],
    );
  });

  it('年をまたぐ期間でも、日ごとのラベルを 0 埋めなしで付ける', () => {
    const model = buildChartModel([], PERIOD_NEW_YEAR, SIZE);

    expect(model.days.map(({ startMs, label }) => ({ startMs, label }))).toEqual([
      { startMs: dayMs(2026, 11, 30), label: '12/30(水)' },
      { startMs: dayMs(2026, 11, 31), label: '12/31(木)' },
      { startMs: dayMs(2027, 0, 1), label: '1/1(金)' },
    ]);
  });
});

describe('buildChartModel（hourTicks: 時刻の目盛り）', () => {
  it('3 日の期間なら、日ごとに 6・12・18 時の 9 本を、日の順で返す', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expect(model.hourTicks.map((tick) => tick.hour)).toEqual([6, 12, 18, 6, 12, 18, 6, 12, 18]);
  });

  it('3 日の期間の目盛りの x は、1 日の幅（84）の 1/4・1/2・3/4 の位置になる', () => {
    const model = buildChartModel([], PERIOD_3, SIZE);

    expectCloseList(
      model.hourTicks.map((tick) => tick.x),
      [57, 78, 99, 141, 162, 183, 225, 246, 267],
    );
  });

  it('7 日の期間なら、21 本を返し、x は 1 日の幅（36）の 1/4・1/2・3/4 の位置になる', () => {
    const model = buildChartModel([], PERIOD_7, SIZE);

    expect(model.hourTicks.map((tick) => tick.hour)).toEqual([
      6, 12, 18, 6, 12, 18, 6, 12, 18, 6, 12, 18, 6, 12, 18, 6, 12, 18, 6, 12, 18,
    ]);
    expectCloseList(
      model.hourTicks.map((tick) => tick.x),
      [45, 54, 63, 81, 90, 99, 117, 126, 135, 153, 162, 171, 189, 198, 207, 225, 234, 243, 261, 270, 279],
    );
  });

  it('1 日の期間なら、3 本を返す', () => {
    const model = buildChartModel([], PERIOD_1, SIZE);

    expect(model.hourTicks.map((tick) => tick.hour)).toEqual([6, 12, 18]);
    expectCloseList(
      model.hourTicks.map((tick) => tick.x),
      [99, 162, 225],
    );
  });
});

describe('buildChartModel（引数）', () => {
  it('渡した記録・期間・大きさ・余白を書き換えない', () => {
    const entries = deepFreeze([tempAt('late', 24, 20, 0, 390), tempAt('early', 22, 7, 0, 372)]);
    const period = deepFreeze({ ...PERIOD_3 });
    const size = deepFreeze({ ...SIZE });
    const margins = deepFreeze({ top: 14, right: 12, bottom: 28, left: 36 });

    buildChartModel(entries, period, size, margins);

    expect({ ids: entries.map((entry) => entry.id), period, size, margins }).toEqual({
      ids: ['late', 'early'],
      period: PERIOD_3,
      size: SIZE,
      margins: { top: 14, right: 12, bottom: 28, left: 36 },
    });
  });
});
