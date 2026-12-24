import { describe, expect, it } from 'vitest';
import { buildChartModel } from '../chart/model';
import { SHEET_LIST_LINE_UNITS, SHEET_LIST_MAX_LINES } from '../domain/limits';
import { dayMs, deepFreeze, isoAt, makeEntry } from '../test/helpers/fixtures';
import type { Entry, Period } from '../domain/types';
import { buildSheetModel, textUnits, wrapText } from './model';

/** 1 枚を作った日時。2026-12-24(木) 14:40 */
const NOW = new Date(2026, 11, 24, 14, 40);

/** 12/22(火)〜12/24(木) の 3 日 */
const PERIOD_3: Period = { startMs: dayMs(2026, 11, 22), endMs: dayMs(2026, 11, 25), days: 3 };
/** 12/18(金)〜12/24(木) の 7 日 */
const PERIOD_7: Period = { startMs: dayMs(2026, 11, 18), endMs: dayMs(2026, 11, 25), days: 7 };
/** 12/24(木) の 1 日だけ */
const PERIOD_1: Period = { startMs: dayMs(2026, 11, 24), endMs: dayMs(2026, 11, 25), days: 1 };

/** 1 枚のグラフの大きさと余白（§9-4） */
const SHEET_SIZE = { width: 420, height: 594 };
const SHEET_MARGINS = { top: 80, right: 24, bottom: 304, left: 48 };

/** 画面設計書の「A4 1 枚の中身」の例に合わせた、3 日分の記録 */
const day1Morning = makeEntry({
  id: 'd1-temp',
  at: isoAt(2026, 11, 22, 8, 0),
  tempTenths: 388,
  symptoms: ['cough'],
});
const day1Med = makeEntry({
  id: 'd1-med',
  at: isoAt(2026, 11, 22, 20, 30),
  tempTenths: null,
  antipyretic: 'oral',
});
const day2Temp = makeEntry({
  id: 'd2-temp',
  at: isoAt(2026, 11, 23, 9, 0),
  tempTenths: 392,
  symptoms: ['cough', 'runnyNose'],
});
const day2Med = makeEntry({
  id: 'd2-med',
  at: isoAt(2026, 11, 23, 14, 35),
  tempTenths: null,
  antipyretic: 'suppository',
});
const day3Memo = makeEntry({
  id: 'd3-memo',
  at: isoAt(2026, 11, 24, 7, 30),
  tempTenths: 372,
  memo: '朝ごはんを半分食べた',
});
const day3Symptom = makeEntry({
  id: 'd3-symptom',
  at: isoAt(2026, 11, 24, 12, 0),
  tempTenths: null,
  symptoms: ['fatigue'],
});
const SAMPLE: Entry[] = [day1Morning, day1Med, day2Temp, day2Med, day3Memo, day3Symptom];

/** かな 40 文字（全部ちがう文字。どこで折り返したか、切れていないかが分かるようにする） */
const MEMO_40 = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらり';

/**
 * 一覧に載る記録を、12/24 の 0:00 から 1 分おきに作る（古い順）。id は "r01"、"r02"…。
 * 1 は 1 行ぶん（短いメモだけ）、2 は 2 行ぶん（体温 + 解熱剤 + 40 文字のメモ。53.4 単位で、46 単位に入らない）。
 */
function listEntries(lineCounts: Array<1 | 2>): Entry[] {
  return lineCounts.map((lineCount, i) => {
    const number = String(i + 1).padStart(2, '0');
    const at = isoAt(2026, 11, 24, 0, i);
    return lineCount === 1
      ? makeEntry({ id: `r${number}`, at, tempTenths: null, memo: `メモ ${number}` })
      : makeEntry({ id: `r${number}`, at, tempTenths: 385, antipyretic: 'oral', memo: MEMO_40 });
  });
}

/** 1 行ぶんの記録を n 件ならべる指定 */
function ones(n: number): Array<1 | 2> {
  return Array.from({ length: n }, () => 1 as const);
}

/** 一覧の結果を、記録の id の並びと、省いた件数にまとめる */
function listSummary(entries: Entry[]): { ids: string[]; omittedCount: number } {
  const model = buildSheetModel('たろう', entries, PERIOD_1, NOW);
  return { ids: model.listRows.map((row) => row.entryId), omittedCount: model.omittedCount };
}

describe('一覧の定数', () => {
  it('一覧は 13 行まで、本文の 1 行は 46 単位まで', () => {
    expect({ SHEET_LIST_MAX_LINES, SHEET_LIST_LINE_UNITS }).toEqual({
      SHEET_LIST_MAX_LINES: 13,
      SHEET_LIST_LINE_UNITS: 46,
    });
  });
});

describe('textUnits（文字の幅の見積もり）', () => {
  it.each([
    { name: '空文字', text: '', units: 0 },
    { name: '全角のかな', text: 'あ', units: 1 },
    { name: '漢字', text: '熱', units: 1 },
    { name: '全角スペース', text: '　', units: 1 },
    { name: '全角の記号 ℃', text: '℃', units: 1 },
    { name: '全角のかっこ', text: '（', units: 1 },
    { name: '全角の英字 Ａ', text: 'Ａ', units: 1 },
    { name: '絵文字（コードポイント 1 つ）', text: '😀', units: 1 },
    { name: 'ASCII の小文字 a', text: 'a', units: 0.6 },
    { name: 'ASCII の小文字 n', text: 'n', units: 0.6 },
    { name: 'ASCII の小文字 v', text: 'v', units: 0.6 },
    { name: 'ASCII の数字 0', text: '0', units: 0.6 },
    { name: 'ASCII の数字 9', text: '9', units: 0.6 },
    { name: 'ASCII の小数点', text: '.', units: 0.6 },
    { name: 'ASCII のコロン', text: ':', units: 0.6 },
    { name: 'ASCII のかっこ', text: '(', units: 0.6 },
    { name: 'ASCII の端 U+0020（半角スペース）', text: ' ', units: 0.6 },
    { name: 'ASCII の端 U+007E（~）', text: '~', units: 0.6 },
    { name: '@ の 1 つ前の ?', text: '?', units: 0.6 },
    { name: 'Z の 1 つ後の [', text: '[', units: 0.6 },
    { name: '幅の広い ASCII: 大文字の A', text: 'A', units: 1 },
    { name: '幅の広い ASCII: 大文字の M', text: 'M', units: 1 },
    { name: '幅の広い ASCII: 大文字の Z', text: 'Z', units: 1 },
    { name: '幅の広い ASCII: 小文字の m', text: 'm', units: 1 },
    { name: '幅の広い ASCII: 小文字の w', text: 'w', units: 1 },
    { name: '幅の広い ASCII: @', text: '@', units: 1 },
    { name: '幅の広い ASCII: %', text: '%', units: 1 },
    { name: '半角カナの端 U+FF61', text: '\uff61', units: 0.6 },
    { name: '半角カナ ｱ', text: 'ｱ', units: 0.6 },
    { name: '半角カナの端 U+FF9F', text: '\uff9f', units: 0.6 },
    { name: '半角カナの 1 つ前 U+FF60', text: '\uff60', units: 1 },
    { name: '半角カナの 1 つ後 U+FFA0', text: '\uffa0', units: 1 },
    { name: 'ASCII の 1 つ前 U+001F', text: '\u001f', units: 1 },
    { name: 'ASCII の 1 つ後 U+007F', text: '\u007f', units: 1 },
  ])('$name は $units', ({ text, units }) => {
    expect(textUnits(text)).toBe(units);
  });

  it.each([
    { name: '0.6 が 3 つ（小数のまま足すと 1.7999… になる）', text: 'aaa', units: 1.8 },
    { name: '0.6 が 5 つ（小数のまま足すと 3.0000…04 になる）', text: 'a'.repeat(5), units: 3 },
    { name: '0.6 が 7 つ（小数のまま足すと 4.1999… になる）', text: 'a'.repeat(7), units: 4.2 },
    { name: '体温の文「38.5℃」', text: '38.5℃', units: 3.4 },
    { name: '日時「12/24(木) 07:30」（ASCII 13 文字と全角 1 文字）', text: '12/24(木) 07:30', units: 8.8 },
    { name: '「解熱剤（飲み薬）」', text: '解熱剤（飲み薬）', units: 8 },
    { name: '体温と解熱剤の文', text: '38.5℃　解熱剤（飲み薬）　', units: 13.4 },
    { name: 'かな 40 文字', text: MEMO_40, units: 40 },
    { name: '絵文字 2 つ（コードポイントで数える）', text: '😀😀', units: 2 },
    { name: '半角カナ 5 つ', text: 'ｱｲｳｴｵ', units: 3 },
    { name: '大文字と小文字のまざり', text: 'Web', units: 2.2 },
  ])('足し算は誤差なく、$name は $units', ({ text, units }) => {
    expect(textUnits(text)).toBe(units);
  });
});

describe('wrapText（幅に合わせて折り返す）', () => {
  it('空文字は、空文字 1 つの配列になる', () => {
    expect(wrapText('', 46)).toEqual(['']);
  });

  it.each([
    { name: '幅より短い', text: 'あい', maxUnits: 3, lines: ['あい'] },
    { name: 'ちょうど幅と同じ', text: 'あいう', maxUnits: 3, lines: ['あいう'] },
    { name: '幅を 1 文字超える', text: 'あいうえ', maxUnits: 3, lines: ['あいう', 'え'] },
    { name: '3 行になる', text: 'あいうえおかき', maxUnits: 3, lines: ['あいう', 'えおか', 'き'] },
    {
      name: 'ちょうど 46 単位（全角 46 文字）',
      text: 'あ'.repeat(46),
      maxUnits: 46,
      lines: ['あ'.repeat(46)],
    },
    {
      name: '46 単位を 1 文字超える（全角 47 文字）',
      text: 'あ'.repeat(47),
      maxUnits: 46,
      lines: ['あ'.repeat(46), 'あ'],
    },
    {
      name: '0.6 が 5 つでちょうど 3（小数の誤差で折り返さない）',
      text: 'aaaaa',
      maxUnits: 3,
      lines: ['aaaaa'],
    },
    { name: '0.6 が 6 つ', text: 'aaaaaa', maxUnits: 3, lines: ['aaaaa', 'a'] },
    {
      name: '幅のちがう文字のまざり（1 + 0.6 + 0.6 + 1 = 3.2 は入らない）',
      text: 'あabい',
      maxUnits: 3,
      lines: ['あab', 'い'],
    },
    { name: '絵文字を途中で割らない', text: '😀😀😀😀', maxUnits: 3, lines: ['😀😀😀', '😀'] },
  ])('$name: 「$text」を $maxUnits 単位で折り返すと $lines になる', ({ text, maxUnits, lines }) => {
    expect(wrapText(text, maxUnits)).toEqual(lines);
  });

  it.each([
    { name: '全角スペース', text: 'あいう　えお', lines: ['あいう', 'えお'] },
    { name: '半角スペース', text: 'あいう えお', lines: ['あいう', 'えお'] },
    { name: '半角と全角のスペースが続く', text: 'あいう 　えお', lines: ['あいう', 'えお'] },
  ])('2 行目の行頭に来た$nameは落とす', ({ text, lines }) => {
    expect(wrapText(text, 3)).toEqual(lines);
  });

  it('3 行目の行頭に来た空白も落とす', () => {
    expect(wrapText('あいうえおか　きく', 3)).toEqual(['あいう', 'えおか', 'きく']);
  });

  it('1 行目の行頭の空白は落とさない', () => {
    expect(wrapText('　あいう', 3)).toEqual(['　あい', 'う']);
  });

  it('行末の空白はそのまま残す', () => {
    expect(wrapText('あい　うえ', 3)).toEqual(['あい　', 'うえ']);
  });

  it('2 行目の途中の空白はそのまま残す', () => {
    expect(wrapText('あいうえ　お', 3)).toEqual(['あいう', 'え　お']);
  });

  it('幅より広い 1 文字でも、1 行に 1 文字は入れる（終わらない折り返しにしない）', () => {
    expect(wrapText('あい', 0.5)).toEqual(['あ', 'い']);
  });

  it('折り返した先が空白だけなら、空の行を作らない', () => {
    expect(wrapText('あいう　', 3)).toEqual(['あいう']);
  });

  it('体温 + 解熱剤 + 40 文字のメモは、46 単位で 2 行になり、つなぐと元の文に戻る', () => {
    const text = `38.5℃　解熱剤（飲み薬）　${MEMO_40}`;

    const lines = wrapText(text, 46);

    expect({ lines, joined: lines.join('') }).toEqual({
      lines: [`38.5℃　解熱剤（飲み薬）　${MEMO_40.slice(0, 32)}`, MEMO_40.slice(32)],
      joined: text,
    });
  });
});

describe('buildSheetModel（見出し）', () => {
  it('呼び名を、渡したまま childName に入れる', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).childName).toBe('たろう');
  });

  it.each([
    {
      name: '同じ年の 3 日なら、終わりの年を省く',
      period: PERIOD_3,
      label: '2026 年 12 月 22 日(火)〜12 月 24 日(木)　3 日分',
    },
    {
      name: '同じ年の 7 日',
      period: PERIOD_7,
      label: '2026 年 12 月 18 日(金)〜12 月 24 日(木)　7 日分',
    },
    {
      name: '1 日だけなら、「〜」と終わりの日を出さない',
      period: PERIOD_1,
      label: '2026 年 12 月 24 日(木)　1 日分',
    },
    {
      name: '年をまたぐなら、両方に年を付ける',
      period: { startMs: dayMs(2026, 11, 30), endMs: dayMs(2027, 0, 2), days: 3 },
      label: '2026 年 12 月 30 日(水)〜2027 年 1 月 1 日(金)　3 日分',
    },
    {
      name: '同じ年で月をまたぐなら、終わりの年だけを省く',
      period: { startMs: dayMs(2026, 10, 29), endMs: dayMs(2026, 11, 2), days: 3 },
      label: '2026 年 11 月 29 日(日)〜12 月 1 日(火)　3 日分',
    },
    {
      name: '終わりが 12/31 でも、同じ年として扱う（終わりは endMs の前の日）',
      period: { startMs: dayMs(2026, 11, 30), endMs: dayMs(2027, 0, 1), days: 2 },
      label: '2026 年 12 月 30 日(水)〜12 月 31 日(木)　2 日分',
    },
  ])('periodLabel: $name', ({ period, label }) => {
    expect(buildSheetModel('たろう', [], period, NOW).periodLabel).toBe(label);
  });

  it.each([
    { now: new Date(2026, 11, 24, 14, 40), label: '作った日時　12/24(木) 14:40' },
    { now: new Date(2027, 0, 5, 9, 5), label: '作った日時　1/5(火) 09:05' },
  ])('createdLabel は「$label」になる', ({ now, label }) => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, now).createdLabel).toBe(label);
  });

  it('period は、渡した期間と同じ中身になる', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).period).toEqual({
      startMs: dayMs(2026, 11, 22),
      endMs: dayMs(2026, 11, 25),
      days: 3,
    });
  });

  it('note は、診断や判定をしない旨の注記になる', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).note).toBe(
      'このアプリは診断や判定をしません。記録は保護者が入力したものです。',
    );
  });
});

describe('buildSheetModel（dayLabels: 日のラベル）', () => {
  it('3 日の期間なら、日ごとのラベルを 3 個返す', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).dayLabels).toEqual([
      '12/22(火)',
      '12/23(水)',
      '12/24(木)',
    ]);
  });

  it('7 日の期間なら、日ごとのラベルを 7 個返す', () => {
    expect(buildSheetModel('たろう', [], PERIOD_7, NOW).dayLabels).toEqual([
      '12/18(金)',
      '12/19(土)',
      '12/20(日)',
      '12/21(月)',
      '12/22(火)',
      '12/23(水)',
      '12/24(木)',
    ]);
  });

  it('1 日の期間なら、その日のラベルを 1 個返す', () => {
    expect(buildSheetModel('たろう', [], PERIOD_1, NOW).dayLabels).toEqual(['12/24(木)']);
  });

  it('年をまたぐ期間でも、月と日を 0 で埋めないラベルを返す', () => {
    const period: Period = { startMs: dayMs(2026, 11, 31), endMs: dayMs(2027, 0, 2), days: 2 };

    expect(buildSheetModel('たろう', [], period, NOW).dayLabels).toEqual(['12/31(木)', '1/1(金)']);
  });
});

describe('buildSheetModel（chart: 1 枚のグラフ）', () => {
  it('plot は 左 48・上 80・右 396・下 290 になる', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).chart.plot).toEqual({
      left: 48,
      top: 80,
      right: 396,
      bottom: 290,
    });
  });

  it('420×594・余白（上 80・右 24・下 304・左 48）で buildChartModel を呼んだ結果と同じになる', () => {
    const model = buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW);

    expect(model.chart).toEqual(buildChartModel(SAMPLE, PERIOD_3, SHEET_SIZE, SHEET_MARGINS));
  });

  it('3 日目の 12:00・38.5℃ の点は、x = 338、y = 185 になる', () => {
    const entry = makeEntry({ id: 'e1', at: isoAt(2026, 11, 24, 12, 0), tempTenths: 385 });

    const chart = buildSheetModel('たろう', [entry], PERIOD_3, NOW).chart;

    expect(chart.points.map((point) => point.entryId)).toEqual(['e1']);
    expect(chart.points[0].x).toBeCloseTo(338, 6);
    expect(chart.points[0].y).toBeCloseTo(185, 6);
  });

  it('グラフには、期間の中の記録だけが入る', () => {
    const before = makeEntry({ id: 'before', at: isoAt(2026, 11, 21, 20, 0), tempTenths: 380, antipyretic: 'oral' });
    const inside = makeEntry({ id: 'inside', at: isoAt(2026, 11, 23, 20, 0), tempTenths: 390, antipyretic: 'oral' });
    const after = makeEntry({ id: 'after', at: isoAt(2026, 11, 25, 0, 0), tempTenths: 370, antipyretic: 'oral' });

    const chart = buildSheetModel('たろう', [before, inside, after], PERIOD_3, NOW).chart;

    expect({
      pointIds: chart.points.map((point) => point.entryId),
      lineIds: chart.medLines.map((line) => line.entryId),
    }).toEqual({ pointIds: ['inside'], lineIds: ['inside'] });
  });

  it('グラフの時刻の目盛りは、日ごとに 6・12・18 時の 9 本になる', () => {
    const chart = buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).chart;

    expect(chart.hourTicks.map((tick) => tick.hour)).toEqual([6, 12, 18, 6, 12, 18, 6, 12, 18]);
  });
});

describe('buildSheetModel（symptomRows: 症状の表）', () => {
  it('行は、症状 7 種を決まった順に、ラベルを付けて返す', () => {
    const model = buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW);

    expect(model.symptomRows.map(({ tag, label }) => ({ tag, label }))).toEqual([
      { tag: 'cough', label: '咳' },
      { tag: 'runnyNose', label: '鼻水' },
      { tag: 'soreThroat', label: 'のどの痛み' },
      { tag: 'vomiting', label: '嘔吐' },
      { tag: 'diarrhea', label: '下痢' },
      { tag: 'stomachache', label: '腹痛' },
      { tag: 'fatigue', label: 'だるさ' },
    ]);
  });

  it('その日にその症状の記録が 1 件でもあれば、その日の印が付く', () => {
    const model = buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW);

    expect(model.symptomRows.map((row) => row.marks)).toEqual([
      [true, true, false],
      [false, true, false],
      [false, false, false],
      [false, false, false],
      [false, false, false],
      [false, false, false],
      [false, false, true],
    ]);
  });

  it('記録が 0 件でも、7 行を返し、印は日数ぶんすべて false になる', () => {
    const model = buildSheetModel('たろう', [], PERIOD_7, NOW);

    expect(model.symptomRows.map((row) => row.marks)).toEqual(
      Array.from({ length: 7 }, () => [false, false, false, false, false, false, false]),
    );
  });

  it('同じ日に同じ症状の記録が 2 件あっても、印は 1 つの true になる', () => {
    const entries = [
      makeEntry({ id: 'a', at: isoAt(2026, 11, 23, 8, 0), tempTenths: null, symptoms: ['vomiting'] }),
      makeEntry({ id: 'b', at: isoAt(2026, 11, 23, 20, 0), tempTenths: null, symptoms: ['vomiting'] }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect(model.symptomRows.map((row) => row.marks)[3]).toEqual([false, true, false]);
  });

  it('23:59 の記録はその日に、0:00 の記録は次の日に印が付く', () => {
    const entries = [
      makeEntry({ id: 'a', at: isoAt(2026, 11, 22, 23, 59), tempTenths: null, symptoms: ['vomiting'] }),
      makeEntry({ id: 'b', at: isoAt(2026, 11, 24, 0, 0), tempTenths: null, symptoms: ['diarrhea'] }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect({
      vomiting: model.symptomRows.map((row) => row.marks)[3],
      diarrhea: model.symptomRows.map((row) => row.marks)[4],
    }).toEqual({ vomiting: [true, false, false], diarrhea: [false, false, true] });
  });

  it('期間の外の記録の症状には、印を付けない', () => {
    const entries = [
      makeEntry({ id: 'before', at: isoAt(2026, 11, 21, 23, 59), tempTenths: null, symptoms: ['stomachache'] }),
      makeEntry({ id: 'after', at: isoAt(2026, 11, 25, 0, 0), tempTenths: null, symptoms: ['stomachache'] }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect(model.symptomRows.map((row) => row.marks)).toEqual(
      Array.from({ length: 7 }, () => [false, false, false]),
    );
  });
});

describe('buildSheetModel（listRows: 解熱剤とメモの一覧）', () => {
  it('解熱剤のある記録とメモのある記録だけを、時刻の昇順で、日時・文・折り返した行を付けて返す', () => {
    const model = buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW);

    expect(model.listRows).toEqual([
      { entryId: 'd1-med', atLabel: '12/22(火) 20:30', text: '解熱剤（飲み薬）', lines: ['解熱剤（飲み薬）'] },
      { entryId: 'd2-med', atLabel: '12/23(水) 14:35', text: '解熱剤（坐薬）', lines: ['解熱剤（坐薬）'] },
      {
        entryId: 'd3-memo',
        atLabel: '12/24(木) 07:30',
        text: '37.2℃　朝ごはんを半分食べた',
        lines: ['37.2℃　朝ごはんを半分食べた'],
      },
    ]);
  });

  it('一覧が 13 行に入るときは、omittedCount は 0 になる', () => {
    expect(buildSheetModel('たろう', SAMPLE, PERIOD_3, NOW).omittedCount).toBe(0);
  });

  it.each([
    {
      name: '解熱剤（飲み薬）だけ',
      entry: { tempTenths: null, antipyretic: 'oral' as const },
      text: '解熱剤（飲み薬）',
    },
    {
      name: '解熱剤（坐薬）だけ',
      entry: { tempTenths: null, antipyretic: 'suppository' as const },
      text: '解熱剤（坐薬）',
    },
    { name: 'メモだけ', entry: { tempTenths: null, memo: 'よく寝た' }, text: 'よく寝た' },
    { name: '体温とメモ', entry: { tempTenths: 372, memo: '朝ごはんを半分食べた' }, text: '37.2℃　朝ごはんを半分食べた' },
    {
      name: '体温と解熱剤',
      entry: { tempTenths: 390, antipyretic: 'suppository' as const },
      text: '39.0℃　解熱剤（坐薬）',
    },
    {
      name: '解熱剤とメモ',
      entry: { tempTenths: null, antipyretic: 'oral' as const, memo: 'よく寝た' },
      text: '解熱剤（飲み薬）　よく寝た',
    },
    {
      name: '体温・解熱剤・メモ',
      entry: { tempTenths: 385, antipyretic: 'oral' as const, memo: 'よく寝た' },
      text: '38.5℃　解熱剤（飲み薬）　よく寝た',
    },
    {
      name: '体温・解熱剤・メモ・症状（症状は文に入れない）',
      entry: { tempTenths: 385, antipyretic: 'oral' as const, memo: 'よく寝た', symptoms: ['cough' as const] },
      text: '38.5℃　解熱剤（飲み薬）　よく寝た',
    },
  ])('文の組み立て: $name の記録は「$text」になり、短い文は 1 行のままになる', ({ entry, text }) => {
    const entries = [makeEntry({ id: 'e1', at: isoAt(2026, 11, 23, 9, 5), ...entry })];

    expect(buildSheetModel('たろう', entries, PERIOD_3, NOW).listRows).toEqual([
      { entryId: 'e1', atLabel: '12/23(水) 09:05', text, lines: [text] },
    ]);
  });

  it.each([
    {
      name: '40 文字のメモだけ（40 単位）',
      entry: { tempTenths: null, memo: MEMO_40 },
      lines: [MEMO_40],
    },
    {
      name: '体温 + 40 文字のメモ（44.4 単位）',
      entry: { tempTenths: 385, memo: MEMO_40 },
      lines: [`38.5℃　${MEMO_40}`],
    },
    {
      name: '解熱剤（坐薬）+ 40 文字のメモ（48 単位）',
      entry: { tempTenths: null, antipyretic: 'suppository' as const, memo: MEMO_40 },
      lines: [`解熱剤（坐薬）　${MEMO_40.slice(0, 38)}`, MEMO_40.slice(38)],
    },
    {
      name: '解熱剤（飲み薬）+ 40 文字のメモ（49 単位）',
      entry: { tempTenths: null, antipyretic: 'oral' as const, memo: MEMO_40 },
      lines: [`解熱剤（飲み薬）　${MEMO_40.slice(0, 37)}`, MEMO_40.slice(37)],
    },
    {
      name: '体温 + 解熱剤（飲み薬）+ 40 文字のメモ（53.4 単位）',
      entry: { tempTenths: 385, antipyretic: 'oral' as const, memo: MEMO_40 },
      lines: [`38.5℃　解熱剤（飲み薬）　${MEMO_40.slice(0, 32)}`, MEMO_40.slice(32)],
    },
  ])('折り返し: $name は、文を切らずに 46 単位で折り返した行になる', ({ entry, lines }) => {
    const entries = [makeEntry({ id: 'e1', at: isoAt(2026, 11, 23, 9, 5), ...entry })];

    expect(buildSheetModel('たろう', entries, PERIOD_3, NOW).listRows).toEqual([
      { entryId: 'e1', atLabel: '12/23(水) 09:05', text: lines.join(''), lines },
    ]);
  });

  it('体温だけの記録と、症状だけの記録は、一覧に入れない', () => {
    const entries = [
      makeEntry({ id: 'temp-only', at: isoAt(2026, 11, 23, 9, 0), tempTenths: 385 }),
      makeEntry({ id: 'symptom-only', at: isoAt(2026, 11, 23, 10, 0), tempTenths: null, symptoms: ['cough'] }),
      makeEntry({ id: 'temp-symptom', at: isoAt(2026, 11, 23, 11, 0), tempTenths: 380, symptoms: ['fatigue'] }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect({ listRows: model.listRows, omittedCount: model.omittedCount }).toEqual({
      listRows: [],
      omittedCount: 0,
    });
  });

  it('渡した並びに関係なく、時刻の昇順で並べる', () => {
    const entries = [
      makeEntry({ id: 'late', at: isoAt(2026, 11, 24, 20, 0), tempTenths: null, memo: '夜' }),
      makeEntry({ id: 'early', at: isoAt(2026, 11, 22, 7, 0), tempTenths: null, memo: '朝' }),
      makeEntry({ id: 'middle', at: isoAt(2026, 11, 23, 12, 0), tempTenths: null, memo: '昼' }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect(model.listRows.map((row) => row.entryId)).toEqual(['early', 'middle', 'late']);
  });

  it('期間の外の記録は、解熱剤やメモがあっても一覧に入れない', () => {
    const entries = [
      makeEntry({ id: 'before', at: isoAt(2026, 11, 21, 23, 59), tempTenths: null, antipyretic: 'oral' }),
      makeEntry({ id: 'inside', at: isoAt(2026, 11, 22, 0, 0), tempTenths: null, memo: '期間の最初' }),
      makeEntry({ id: 'after', at: isoAt(2026, 11, 25, 0, 0), tempTenths: null, memo: '期間の後' }),
    ];

    const model = buildSheetModel('たろう', entries, PERIOD_3, NOW);

    expect({ listRows: model.listRows, omittedCount: model.omittedCount }).toEqual({
      listRows: [{ entryId: 'inside', atLabel: '12/22(火) 00:00', text: '期間の最初', lines: ['期間の最初'] }],
      omittedCount: 0,
    });
  });
});

describe('buildSheetModel（一覧が 13 行に入るか）', () => {
  it('1 行の記録がちょうど 13 件なら、全部を載せ、omittedCount は 0 になる', () => {
    const entries = listEntries(ones(SHEET_LIST_MAX_LINES));

    expect(listSummary(entries)).toEqual({ ids: entries.map((entry) => entry.id), omittedCount: 0 });
  });

  it('1 行の記録 11 件と 2 行の記録 1 件（合計ちょうど 13 行）なら、全部を載せ、omittedCount は 0 になる', () => {
    const entries = listEntries([...ones(SHEET_LIST_MAX_LINES - 2), 2]);

    expect(listSummary(entries)).toEqual({ ids: entries.map((entry) => entry.id), omittedCount: 0 });
  });

  it('2 行の記録 6 件と 1 行の記録 1 件（合計ちょうど 13 行）なら、全部を載せる', () => {
    const entries = listEntries([2, 2, 2, 1, 2, 2, 2]);

    expect(listSummary(entries)).toEqual({ ids: entries.map((entry) => entry.id), omittedCount: 0 });
  });

  it('1 行の記録が 14 件（14 行ぶん）なら、新しい 12 件だけを時刻の昇順で載せ、omittedCount は 2 になる', () => {
    const entries = listEntries(ones(SHEET_LIST_MAX_LINES + 1));

    expect(listSummary(entries)).toEqual({ ids: entries.slice(2).map((entry) => entry.id), omittedCount: 2 });
  });

  it('14 件のとき、残った最初の行は 3 番目に古い記録、最後の行はいちばん新しい記録になる', () => {
    const model = buildSheetModel('たろう', listEntries(ones(SHEET_LIST_MAX_LINES + 1)), PERIOD_1, NOW);

    expect([model.listRows[0], model.listRows[model.listRows.length - 1]]).toEqual([
      { entryId: 'r03', atLabel: '12/24(木) 00:02', text: 'メモ 03', lines: ['メモ 03'] },
      { entryId: 'r14', atLabel: '12/24(木) 00:13', text: 'メモ 14', lines: ['メモ 14'] },
    ]);
  });

  it('14 件を逆の順で渡しても、新しい 12 件を時刻の昇順で載せる', () => {
    const entries = listEntries(ones(SHEET_LIST_MAX_LINES + 1));

    expect(listSummary([...entries].reverse())).toEqual({
      ids: entries.slice(2).map((entry) => entry.id),
      omittedCount: 2,
    });
  });

  it('いちばん古い記録が 2 行で、合計が 14 行になるなら、新しい 12 件（12 行）を載せ、omittedCount は 1 になる', () => {
    const entries = listEntries([2, ...ones(SHEET_LIST_MAX_LINES - 1)]);

    expect(listSummary(entries)).toEqual({ ids: entries.slice(1).map((entry) => entry.id), omittedCount: 1 });
  });

  it('入らない 2 行の記録に当たったら止まり、それより古い 1 行の記録は拾わない', () => {
    // 古い順に: r01（1 行）、r02（2 行）、r03〜r13（1 行が 11 件）。合計 14 行。
    // 新しい側から 11 行を取ると、r02 の 2 行は入らない（13 行になる）。r01 は入る長さだが、拾わない
    const entries = listEntries([1, 2, ...ones(SHEET_LIST_MAX_LINES - 2)]);

    expect(listSummary(entries)).toEqual({ ids: entries.slice(2).map((entry) => entry.id), omittedCount: 2 });
  });

  it('いちばん新しい記録が 2 行のときは、それを含めてちょうど 12 行ぶんで止まる', () => {
    // 古い順に: r01、r02（1 行）、r03〜r12（1 行が 10 件）、r13（2 行）。合計 14 行
    const entries = listEntries([...ones(SHEET_LIST_MAX_LINES - 1), 2]);

    expect(listSummary(entries)).toEqual({ ids: entries.slice(2).map((entry) => entry.id), omittedCount: 2 });
  });

  it('2 行の記録が 7 件（14 行ぶん）なら、新しい 6 件（12 行）を載せ、omittedCount は 1 になる', () => {
    const entries = listEntries([2, 2, 2, 2, 2, 2, 2]);

    expect(listSummary(entries)).toEqual({ ids: entries.slice(1).map((entry) => entry.id), omittedCount: 1 });
  });

  it('省くときも、載せた行の text は全文のまま、lines は折り返した行のままになる', () => {
    const model = buildSheetModel('たろう', listEntries([2, 2, 2, 2, 2, 2, 2]), PERIOD_1, NOW);

    expect(model.listRows[0]).toEqual({
      entryId: 'r02',
      atLabel: '12/24(木) 00:01',
      text: `38.5℃　解熱剤（飲み薬）　${MEMO_40}`,
      lines: [`38.5℃　解熱剤（飲み薬）　${MEMO_40.slice(0, 32)}`, MEMO_40.slice(32)],
    });
  });

  it('一覧に載らない記録（体温だけ）は、行数にも omittedCount にも数えない', () => {
    const tempOnly = Array.from({ length: 5 }, (_, i) =>
      makeEntry({ id: `t${i}`, at: isoAt(2026, 11, 24, 12, i), tempTenths: 380 + i }),
    );
    const listed = listEntries(ones(SHEET_LIST_MAX_LINES));

    expect(listSummary([...listed, ...tempOnly])).toEqual({
      ids: listed.map((entry) => entry.id),
      omittedCount: 0,
    });
  });
});

describe('buildSheetModel（引数）', () => {
  it('渡した記録と期間を書き換えない', () => {
    const entries = deepFreeze([
      makeEntry({ id: 'late', at: isoAt(2026, 11, 24, 20, 0), tempTenths: null, memo: '夜' }),
      makeEntry({ id: 'early', at: isoAt(2026, 11, 22, 7, 0), tempTenths: null, memo: '朝' }),
    ]);
    const period = deepFreeze({ ...PERIOD_3 });

    buildSheetModel('たろう', entries, period, NOW);

    expect({ ids: entries.map((entry) => entry.id), period }).toEqual({
      ids: ['late', 'early'],
      period: PERIOD_3,
    });
  });
});
