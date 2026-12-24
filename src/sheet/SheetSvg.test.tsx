import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SHEET_NOTE, sheetOmitted } from '../domain/messages';
import type { Entry, Period } from '../domain/types';
import { dayMs, isoAt, makeEntry } from '../test/helpers/fixtures';
import { drawnTextElements, inheritedAttribute, numberAttribute } from '../test/helpers/svg';
import { SheetSvg } from './SheetSvg';
import { buildSheetModel } from './model';

/** 1 枚を作った日時。2026-12-24(木) 14:40 */
const NOW = new Date(2026, 11, 24, 14, 40);

/** 12/22(火)〜12/24(木) の 3 日 */
const PERIOD_3: Period = { startMs: dayMs(2026, 11, 22), endMs: dayMs(2026, 11, 25), days: 3 };
/** 12/24(木) の 1 日だけ */
const PERIOD_1: Period = { startMs: dayMs(2026, 11, 24), endMs: dayMs(2026, 11, 25), days: 1 };

/** かな 40 文字（全部ちがう文字。切れていないかが分かるようにする） */
const MEMO_40 = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらり';

/** 体温 + 解熱剤 + 40 文字のメモ（53.4 単位）を、46 単位で折り返した 2 行 */
const LONG_LINES = [`38.5℃　解熱剤（飲み薬）　${MEMO_40.slice(0, 32)}`, MEMO_40.slice(32)];

/** 記録から 1 枚を描き、その <svg> を返す */
function renderSheet(entries: Entry[], period: Period): SVGSVGElement {
  const { container } = render(<SheetSvg model={buildSheetModel('たろう', entries, period, NOW)} />);
  const svg = container.querySelector('svg');
  if (svg === null) {
    throw new Error('<svg> が描かれていません');
  }
  return svg;
}

/** 描かれた文字を、1 かたまりずつの文字列で返す */
function drawnTexts(svg: SVGSVGElement): string[] {
  return drawnTextElements(svg).map((element) => element.textContent ?? '');
}

/** その文字列ちょうどを描いている要素を返す。1 つでなければ、その場でテストを落とす */
function textElementOf(svg: SVGSVGElement, text: string): Element {
  const found = drawnTextElements(svg).filter((element) => element.textContent === text);
  if (found.length !== 1) {
    throw new Error(`「${text}」を描いている要素が ${found.length} 個あります（1 個のはず）`);
  }
  return found[0];
}

/** 一覧に載る 1 行ぶんの記録（短いメモだけ）を、12/24 の 0:00 から 1 分おきに count 件作る。id は "r01"… */
function oneLineEntries(count: number): Entry[] {
  return Array.from({ length: count }, (_, i) => {
    const number = String(i + 1).padStart(2, '0');
    return makeEntry({ id: `r${number}`, at: isoAt(2026, 11, 24, 0, i), tempTenths: null, memo: `メモ ${number}` });
  });
}

/** 塗らない丸（○）と、塗った丸（●）の数。<circle> と、文字で描いた印の両方を数える */
function countMarks(svg: SVGSVGElement): { open: number; solid: number } {
  const circles = Array.from(svg.querySelectorAll('circle'));
  const openCircles = circles.filter((circle) => {
    const stroke = inheritedAttribute(circle, 'stroke');
    return inheritedAttribute(circle, 'fill') === 'none' && stroke !== null && stroke !== 'none';
  });
  const texts = drawnTexts(svg);
  return {
    open: openCircles.length + texts.filter((text) => text === '○').length,
    solid: circles.length - openCircles.length + texts.filter((text) => text === '●').length,
  };
}

describe('SheetSvg（解熱剤とメモの一覧: 文字を切らない）', () => {
  const longEntry = makeEntry({
    id: 'long',
    at: isoAt(2026, 11, 24, 7, 30),
    tempTenths: 385,
    antipyretic: 'oral',
    memo: MEMO_40,
  });

  it('体温 + 解熱剤 + 40 文字のメモの行は、折り返した 2 行を 1 行ずつ、全文で描く', () => {
    const svg = renderSheet([longEntry], PERIOD_1);

    expect(drawnTexts(svg).filter((text) => LONG_LINES.includes(text))).toEqual(LONG_LINES);
  });

  it('どの文字も「…」で切らない', () => {
    const svg = renderSheet([longEntry], PERIOD_1);

    expect(drawnTexts(svg).filter((text) => text.includes('…'))).toEqual([]);
  });

  it('2 行目は、1 行目の本文と同じ横の位置で、1 行目より下に描く', () => {
    const svg = renderSheet([longEntry], PERIOD_1);
    const first = textElementOf(svg, LONG_LINES[0]);
    const second = textElementOf(svg, LONG_LINES[1]);

    expect({
      sameColumn: numberAttribute(second, 'x') === numberAttribute(first, 'x'),
      below: numberAttribute(second, 'y') > numberAttribute(first, 'y'),
    }).toEqual({ sameColumn: true, below: true });
  });

  it('2 行になった記録の次の記録は、その 2 行目より下に描く（重ならない）', () => {
    const next = makeEntry({ id: 'next', at: isoAt(2026, 11, 24, 8, 0), tempTenths: null, memo: 'よく寝た' });
    const svg = renderSheet([longEntry, next], PERIOD_1);

    const ys = [...LONG_LINES, 'よく寝た'].map((text) => numberAttribute(textElementOf(svg, text), 'y'));

    expect({ secondBelowFirst: ys[1] > ys[0], nextBelowSecond: ys[2] > ys[1] }).toEqual({
      secondBelowFirst: true,
      nextBelowSecond: true,
    });
  });

  it('行の日時は、本文とは別に、本文より左に描く', () => {
    const svg = renderSheet([longEntry], PERIOD_1);
    const atLabel = textElementOf(svg, '12/24(木) 07:30');
    const first = textElementOf(svg, LONG_LINES[0]);

    expect({
      leftOfText: numberAttribute(atLabel, 'x') < numberAttribute(first, 'x'),
      sameLine: numberAttribute(atLabel, 'y') === numberAttribute(first, 'y'),
    }).toEqual({ leftOfText: true, sameLine: true });
  });

  it('13 行ちょうどの一覧は、全部の行を、上から順に重ならずに、注記より上に描く', () => {
    const entries = oneLineEntries(13);
    const svg = renderSheet(entries, PERIOD_1);
    const memos = entries.map((entry) => entry.memo);

    const ys = memos.map((memo) => numberAttribute(textElementOf(svg, memo), 'y'));
    const noteY = numberAttribute(textElementOf(svg, SHEET_NOTE), 'y');

    expect({
      increasing: ys.every((y, index) => index === 0 || y > ys[index - 1]),
      aboveNote: ys.every((y) => y < noteY),
      omittedTexts: drawnTexts(svg).filter((text) => text.startsWith('ほか')),
    }).toEqual({ increasing: true, aboveNote: true, omittedTexts: [] });
  });
});

describe('SheetSvg（入りきらない古い行を省いたとき）', () => {
  it('省いた件数の文を 1 回だけ描き、省かれた古い記録は描かない', () => {
    const svg = renderSheet(oneLineEntries(14), PERIOD_1);

    const texts = drawnTexts(svg);

    expect({
      omitted: texts.filter((text) => text.startsWith('ほか')),
      droppedRows: texts.filter((text) => text === 'メモ 01' || text === 'メモ 02'),
      firstKeptRow: texts.filter((text) => text === 'メモ 03'),
    }).toEqual({ omitted: [sheetOmitted(2)], droppedRows: [], firstKeptRow: ['メモ 03'] });
  });

  it('省いた件数の文は、一覧の一番上（残ったどの行よりも上）に描く', () => {
    const entries = oneLineEntries(14);
    const svg = renderSheet(entries, PERIOD_1);
    const keptMemos = entries.slice(2).map((entry) => entry.memo);

    const omittedY = numberAttribute(textElementOf(svg, sheetOmitted(2)), 'y');
    const rowYs = keptMemos.map((memo) => numberAttribute(textElementOf(svg, memo), 'y'));

    expect(rowYs.filter((y) => y <= omittedY)).toEqual([]);
  });

  it('省いたときも、残った行（12 行）は、注記より上に収まる', () => {
    const entries = oneLineEntries(14);
    const svg = renderSheet(entries, PERIOD_1);
    const noteY = numberAttribute(textElementOf(svg, SHEET_NOTE), 'y');

    const rowYs = entries.slice(2).map((entry) => numberAttribute(textElementOf(svg, entry.memo), 'y'));

    expect(rowYs.filter((y) => y >= noteY)).toEqual([]);
  });
});

describe('SheetSvg（症状の表の印）', () => {
  /** 体温の点が 1 つ、症状の印が 3 つ（12/22 の咳、12/23 の咳とだるさ）になる記録 */
  const withSymptoms = [
    makeEntry({ id: 'a', at: isoAt(2026, 11, 22, 8, 0), tempTenths: 388, symptoms: ['cough'] }),
    makeEntry({ id: 'b', at: isoAt(2026, 11, 23, 9, 0), tempTenths: null, symptoms: ['cough', 'fatigue'], memo: 'よく寝た' }),
  ];
  /** 上と同じ記録から、症状だけを外したもの */
  const withoutSymptoms = withSymptoms.map((entry) => ({ ...entry, symptoms: [] }));

  it('症状の印は、塗らない丸（○）で、印の数だけ増える。塗った丸（●）は増えない', () => {
    const marked = countMarks(renderSheet(withSymptoms, PERIOD_3));
    const plain = countMarks(renderSheet(withoutSymptoms, PERIOD_3));

    expect({ openAdded: marked.open - plain.open, solidAdded: marked.solid - plain.solid }).toEqual({
      openAdded: 3,
      solidAdded: 0,
    });
  });
});
