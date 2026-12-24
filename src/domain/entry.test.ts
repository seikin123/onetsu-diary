import { describe, expect, it } from 'vitest';
import {
  UUID_V4_PATTERN,
  clone,
  deepFreeze,
  isoAt,
  makeChild,
  makeData,
  makeEntry,
} from '../test/helpers/fixtures';
import {
  addEntry,
  createEntry,
  entriesOfChild,
  removeEntry,
  replaceEntry,
  sortEntriesByTime,
  updateEntry,
} from './entry';
import type { EntryDraft, EntryError } from './entry';
import type { Entry, SymptomTag } from './types';

/** 「いま」。2026-12-24(木) 14:40 */
const NOW = new Date(2026, 11, 24, 14, 40);
const ONE_MS_AFTER_NOW = new Date(NOW.getTime() + 1);

/** 直す前の記録（updateEntry に渡す） */
const ORIGINAL: Entry = {
  id: 'original-id',
  childId: 'c1',
  at: '2026-12-24T01:00:00.000Z',
  tempTenths: 390,
  antipyretic: 'oral',
  symptoms: ['cough'],
  memo: '前のメモ',
};

/** 既定の下書き: 子ども c1、2026-12-24 14:32、38.5℃ だけ */
function draftOf(overrides: Partial<EntryDraft> = {}): EntryDraft {
  return {
    childId: 'c1',
    at: new Date(2026, 11, 24, 14, 32),
    tempTenths: 385,
    antipyretic: null,
    symptoms: [],
    memo: '',
    ...overrides,
  };
}

/** 既定の下書きから作られるはずの記録（id を除く） */
const EXPECTED_BASE: Omit<Entry, 'id'> = {
  childId: 'c1',
  at: '2026-12-24T05:32:00.000Z',
  tempTenths: 385,
  antipyretic: null,
  symptoms: [],
  memo: '',
};

const ALL_SYMPTOMS: SymptomTag[] = [
  'cough',
  'runnyNose',
  'soreThroat',
  'vomiting',
  'diarrhea',
  'stomachache',
  'fatigue',
];

const MEMO_40 = 'あ'.repeat(40);
const MEMO_41 = 'あ'.repeat(41);

/** 改行のほかの制御文字（U+0000〜U+001F と U+007F）の代表 */
const MEMO_CONTROL_CHARS = [
  { name: 'U+0000', char: '\u0000' },
  { name: 'U+0001', char: '\u0001' },
  { name: 'タブ U+0009', char: '\t' },
  { name: '垂直タブ U+000B', char: '\u000b' },
  { name: 'U+001F', char: '\u001f' },
  { name: 'U+007F', char: '\u007f' },
];

/** 確かめを通る下書きと、保存する形 */
const VALID_CASES: Array<{ name: string; draft: Partial<EntryDraft>; expected: Partial<Entry> }> = [
  { name: '体温だけの下書き', draft: {}, expected: {} },
  { name: '体温が下の端（350）', draft: { tempTenths: 350 }, expected: { tempTenths: 350 } },
  { name: '体温が上の端（420）', draft: { tempTenths: 420 }, expected: { tempTenths: 420 } },
  {
    name: '解熱剤（飲み薬）だけ',
    draft: { tempTenths: null, antipyretic: 'oral' },
    expected: { tempTenths: null, antipyretic: 'oral' },
  },
  {
    name: '解熱剤（坐薬）だけ',
    draft: { tempTenths: null, antipyretic: 'suppository' },
    expected: { tempTenths: null, antipyretic: 'suppository' },
  },
  {
    name: '症状だけ',
    draft: { tempTenths: null, symptoms: ['cough'] },
    expected: { tempTenths: null, symptoms: ['cough'] },
  },
  {
    name: 'メモだけ',
    draft: { tempTenths: null, memo: 'よく寝た' },
    expected: { tempTenths: null, memo: 'よく寝た' },
  },
  {
    name: '体温・解熱剤・症状・メモがそろった下書き',
    draft: { tempTenths: 372, antipyretic: 'suppository', symptoms: ['runnyNose'], memo: 'よく寝た' },
    expected: { tempTenths: 372, antipyretic: 'suppository', symptoms: ['runnyNose'], memo: 'よく寝た' },
  },
  {
    name: 'at が now とちょうど同じ',
    draft: { at: new Date(NOW.getTime()) },
    expected: { at: '2026-12-24T05:40:00.000Z' },
  },
  {
    name: 'at が now の 1 ミリ秒前',
    draft: { at: new Date(NOW.getTime() - 1) },
    expected: { at: '2026-12-24T05:39:59.999Z' },
  },
  { name: 'メモがちょうど 40 文字', draft: { memo: MEMO_40 }, expected: { memo: MEMO_40 } },
  {
    name: 'メモが絵文字 40 個（UTF-16 では 80 単位、コードポイントでは 40）',
    draft: { memo: '😀'.repeat(40) },
    expected: { memo: '😀'.repeat(40) },
  },
  {
    name: 'メモがかな 20 文字と絵文字 20 個（コードポイントで 40）',
    draft: { memo: 'あ'.repeat(20) + '😀'.repeat(20) },
    expected: { memo: 'あ'.repeat(20) + '😀'.repeat(20) },
  },
  {
    name: 'メモの前後の空白を除くと 40 文字',
    draft: { memo: `  ${MEMO_40}  ` },
    expected: { memo: MEMO_40 },
  },
  {
    name: 'メモの末尾の改行を除くと 40 文字',
    draft: { memo: `${MEMO_40}\n` },
    expected: { memo: MEMO_40 },
  },
  {
    name: 'メモの途中に改行がある',
    draft: { memo: '朝ごはんを\n半分食べた' },
    expected: { memo: '朝ごはんを 半分食べた' },
  },
  {
    name: 'メモの前後に空白と改行があり、途中にも改行がある',
    draft: { memo: ' \n朝ごはんを\n半分食べた\n ' },
    expected: { memo: '朝ごはんを 半分食べた' },
  },
  {
    name: 'メモの途中に \\r\\n がある（1 つの改行として、半角スペース 1 つ）',
    draft: { memo: '朝ごはんを\r\n半分食べた' },
    expected: { memo: '朝ごはんを 半分食べた' },
  },
  {
    name: 'メモの途中に \\r がある',
    draft: { memo: '朝ごはんを\r半分食べた' },
    expected: { memo: '朝ごはんを 半分食べた' },
  },
  {
    name: 'メモの途中に \\n が 2 つ続く（1 つずつ半角スペースになり、2 つ並ぶ）',
    draft: { memo: '朝ごはんを\n\n半分食べた' },
    expected: { memo: '朝ごはんを  半分食べた' },
  },
  {
    name: 'メモの途中に \\r\\n が 2 つ続く（半角スペース 2 つ）',
    draft: { memo: '朝ごはんを\r\n\r\n半分食べた' },
    expected: { memo: '朝ごはんを  半分食べた' },
  },
  {
    name: 'メモが 20 文字 + \\r\\n + 19 文字（置き換えた後でちょうど 40 文字）',
    draft: { memo: `${'あ'.repeat(20)}\r\n${'い'.repeat(19)}` },
    expected: { memo: `${'あ'.repeat(20)} ${'い'.repeat(19)}` },
  },
  ...MEMO_CONTROL_CHARS.map(({ name, char }) => ({
    name: `メモの途中に制御文字（${name}）がある（半角スペース 1 つになる）`,
    draft: { memo: `朝ごはんを${char}半分食べた` },
    expected: { memo: '朝ごはんを 半分食べた' },
  })),
  {
    name: 'メモの途中にタブが 2 つ続く（1 つずつ半角スペースになり、2 つ並ぶ）',
    draft: { memo: '朝ごはんを\t\t半分食べた' },
    expected: { memo: '朝ごはんを  半分食べた' },
  },
  {
    name: 'メモの途中に \\r\\n とタブが続く（\\r\\n で 1 つ、タブで 1 つ）',
    draft: { memo: '朝ごはんを\r\n\t半分食べた' },
    expected: { memo: '朝ごはんを  半分食べた' },
  },
  {
    name: 'メモの前後にタブと U+0001 がある（半角スペースにした後で、前後の空白として除く）',
    draft: { memo: '\t\u0001朝ごはんを半分食べた\u0001\t' },
    expected: { memo: '朝ごはんを半分食べた' },
  },
  {
    name: '体温があり、メモがタブだけ（メモは空になる）',
    draft: { tempTenths: 385, memo: '\t\t' },
    expected: { tempTenths: 385, memo: '' },
  },
  {
    name: 'メモが 20 文字 + タブ + 19 文字（置き換えた後でちょうど 40 文字）',
    draft: { memo: `${'あ'.repeat(20)}\t${'い'.repeat(19)}` },
    expected: { memo: `${'あ'.repeat(20)} ${'い'.repeat(19)}` },
  },
  {
    name: 'メモの前後のタブを除くと 40 文字',
    draft: { memo: `\t${MEMO_40}\t` },
    expected: { memo: MEMO_40 },
  },
  {
    name: '症状に重複があり、並びがばらばら',
    draft: { symptoms: ['fatigue', 'cough', 'cough', 'vomiting'] },
    expected: { symptoms: ['cough', 'vomiting', 'fatigue'] },
  },
  {
    name: '症状 7 種を逆の順で渡す',
    draft: { symptoms: [...ALL_SYMPTOMS].reverse() },
    expected: { symptoms: ALL_SYMPTOMS },
  },
];

/** 確かめで落ちる下書きと、返る誤り（並びも決まりのとおり） */
const INVALID_CASES: Array<{ name: string; draft: Partial<EntryDraft>; errors: EntryError[] }> = [
  { name: '体温・解熱剤・症状・メモがすべて無い', draft: { tempTenths: null }, errors: ['empty'] },
  {
    name: '中身が無く、メモが半角スペースだけ',
    draft: { tempTenths: null, memo: '   ' },
    errors: ['empty'],
  },
  { name: '中身が無く、メモが改行だけ', draft: { tempTenths: null, memo: '\n' }, errors: ['empty'] },
  { name: '中身が無く、メモがタブだけ', draft: { tempTenths: null, memo: '\t' }, errors: ['empty'] },
  {
    name: '中身が無く、メモが制御文字（U+0001 と U+007F）だけ',
    draft: { tempTenths: null, memo: '\u0001\u007f' },
    errors: ['empty'],
  },
  {
    name: '中身が無く、メモが全角スペースだけ',
    draft: { tempTenths: null, memo: '　' },
    errors: ['empty'],
  },
  { name: 'at が now の 1 ミリ秒先', draft: { at: ONE_MS_AFTER_NOW }, errors: ['futureTime'] },
  { name: 'at が翌日', draft: { at: new Date(2026, 11, 25, 9, 0) }, errors: ['futureTime'] },
  { name: 'メモが 41 文字', draft: { memo: MEMO_41 }, errors: ['memoTooLong'] },
  { name: 'メモが絵文字 41 個', draft: { memo: '😀'.repeat(41) }, errors: ['memoTooLong'] },
  {
    name: 'メモの途中の改行を空白に置き換えると 41 文字',
    draft: { memo: `${'あ'.repeat(20)}\n${'い'.repeat(20)}` },
    errors: ['memoTooLong'],
  },
  {
    name: 'メモが 20 文字 + \\r\\n + 20 文字（置き換えた後で 41 文字）',
    draft: { memo: `${'あ'.repeat(20)}\r\n${'い'.repeat(20)}` },
    errors: ['memoTooLong'],
  },
  {
    name: 'メモが 20 文字 + タブ + 20 文字（置き換えた後で 41 文字）',
    draft: { memo: `${'あ'.repeat(20)}\t${'い'.repeat(20)}` },
    errors: ['memoTooLong'],
  },
  { name: '体温が 349', draft: { tempTenths: 349 }, errors: ['tempOutOfRange'] },
  { name: '体温が 421', draft: { tempTenths: 421 }, errors: ['tempOutOfRange'] },
  { name: '体温が 0', draft: { tempTenths: 0 }, errors: ['tempOutOfRange'] },
  { name: '体温が整数でない（385.5）', draft: { tempTenths: 385.5 }, errors: ['tempOutOfRange'] },
  { name: '体温が NaN', draft: { tempTenths: Number.NaN }, errors: ['tempOutOfRange'] },
  {
    name: '中身が無く、時刻も先（empty と futureTime）',
    draft: { tempTenths: null, at: ONE_MS_AFTER_NOW },
    errors: ['empty', 'futureTime'],
  },
  {
    name: '時刻が先で、メモが長い（futureTime と memoTooLong）',
    draft: { at: ONE_MS_AFTER_NOW, memo: MEMO_41 },
    errors: ['futureTime', 'memoTooLong'],
  },
  {
    name: '時刻が先で、体温が範囲の外（futureTime と tempOutOfRange）',
    draft: { at: ONE_MS_AFTER_NOW, tempTenths: 421 },
    errors: ['futureTime', 'tempOutOfRange'],
  },
  {
    name: 'メモが長く、体温が範囲の外（memoTooLong と tempOutOfRange）',
    draft: { memo: MEMO_41, tempTenths: 349 },
    errors: ['memoTooLong', 'tempOutOfRange'],
  },
  {
    name: '時刻が先で、メモが長く、体温が範囲の外（3 つとも）',
    draft: { at: ONE_MS_AFTER_NOW, memo: MEMO_41, tempTenths: 421 },
    errors: ['futureTime', 'memoTooLong', 'tempOutOfRange'],
  },
];

describe('createEntry（下書きを確かめて記録を作る）', () => {
  it.each(VALID_CASES)('$name は、整えた形の記録になる', ({ draft, expected }) => {
    const result = createEntry(draftOf(draft), NOW, () => 'new-id');

    expect(result).toEqual({ ok: true, value: { id: 'new-id', ...EXPECTED_BASE, ...expected } });
  });

  it.each(INVALID_CASES)('$name と、誤りを決まりの順で返す', ({ draft, errors }) => {
    const result = createEntry(draftOf(draft), NOW, () => 'new-id');

    expect(result).toEqual({ ok: false, error: errors });
  });

  it('childId は下書きのものが入る', () => {
    const result = createEntry(draftOf({ childId: 'c2' }), NOW, () => 'new-id');

    expect(result).toEqual({ ok: true, value: { id: 'new-id', ...EXPECTED_BASE, childId: 'c2' } });
  });

  it('newId を省くと、id は UUID v4 の形になる', () => {
    const result = createEntry(draftOf(), NOW);

    expect(result.ok ? result.value.id : '（失敗）').toMatch(UUID_V4_PATTERN);
  });

  it('newId を省いて 2 回作ると、違う id になる', () => {
    const first = createEntry(draftOf(), NOW);
    const second = createEntry(draftOf(), NOW);

    expect(first.ok && second.ok && first.value.id !== second.value.id).toBe(true);
  });

  it('下書きを書き換えない', () => {
    const draft = deepFreeze(
      draftOf({ symptoms: ['fatigue', 'cough', 'cough'], memo: ' 朝ごはんを\n半分食べた ' }),
    );

    createEntry(draft, NOW, () => 'new-id');

    expect({ symptoms: draft.symptoms, memo: draft.memo, atMs: draft.at.getTime() }).toEqual({
      symptoms: ['fatigue', 'cough', 'cough'],
      memo: ' 朝ごはんを\n半分食べた ',
      atMs: new Date(2026, 11, 24, 14, 32).getTime(),
    });
  });
});

describe('updateEntry（id を保ったまま中身を置き換える）', () => {
  it.each(VALID_CASES)('$name は、元の id のまま、整えた形の記録になる', ({ draft, expected }) => {
    const result = updateEntry(ORIGINAL, draftOf(draft), NOW);

    expect(result).toEqual({ ok: true, value: { id: 'original-id', ...EXPECTED_BASE, ...expected } });
  });

  it.each(INVALID_CASES)('$name と、誤りを決まりの順で返す', ({ draft, errors }) => {
    const result = updateEntry(ORIGINAL, draftOf(draft), NOW);

    expect(result).toEqual({ ok: false, error: errors });
  });

  it('元の記録にあった解熱剤・症状・メモは残らず、下書きの中身だけになる', () => {
    const draft = draftOf({
      at: new Date(2026, 11, 24, 12, 0),
      tempTenths: null,
      antipyretic: null,
      symptoms: ['fatigue'],
      memo: '',
    });

    const result = updateEntry(ORIGINAL, draft, NOW);

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'original-id',
        childId: 'c1',
        at: '2026-12-24T03:00:00.000Z',
        tempTenths: null,
        antipyretic: null,
        symptoms: ['fatigue'],
        memo: '',
      },
    });
  });

  it('childId も下書きのものに置き換わる', () => {
    const result = updateEntry(ORIGINAL, draftOf({ childId: 'c2' }), NOW);

    expect(result).toEqual({ ok: true, value: { id: 'original-id', ...EXPECTED_BASE, childId: 'c2' } });
  });

  it('元の記録と下書きを書き換えない', () => {
    const original = deepFreeze(clone(ORIGINAL));
    const draft = deepFreeze(draftOf({ symptoms: ['fatigue', 'cough'], memo: ' メモ\n2 行目 ' }));

    updateEntry(original, draft, NOW);

    expect({ original, symptoms: draft.symptoms, memo: draft.memo }).toEqual({
      original: ORIGINAL,
      symptoms: ['fatigue', 'cough'],
      memo: ' メモ\n2 行目 ',
    });
  });
});

describe('addEntry（記録を足す）', () => {
  const child = makeChild();
  const e1 = makeEntry({ id: 'e1', at: isoAt(2026, 11, 24, 8, 0) });
  const e2 = makeEntry({ id: 'e2', at: isoAt(2026, 11, 24, 12, 0), tempTenths: 372 });
  const added = makeEntry({ id: 'e3', at: isoAt(2026, 11, 24, 10, 0), tempTenths: 390 });

  it('記録が 0 件のデータに足すと、その 1 件だけになる', () => {
    const result = addEntry(makeData([child]), added);

    expect(result).toEqual({ schemaVersion: 1, children: [child], entries: [added] });
  });

  it('足した記録が 1 件だけ入る', () => {
    const result = addEntry(makeData([child], [e1, e2]), added);

    expect(result.entries.filter((entry) => entry.id === 'e3')).toEqual([added]);
  });

  it('前からあった記録は、中身も並びも変わらない', () => {
    const result = addEntry(makeData([child], [e1, e2]), added);

    expect(result.entries.filter((entry) => entry.id !== 'e3')).toEqual([e1, e2]);
  });

  it('子どもと schemaVersion は変わらない', () => {
    const result = addEntry(makeData([child], [e1, e2]), added);

    expect({ schemaVersion: result.schemaVersion, children: result.children }).toEqual({
      schemaVersion: 1,
      children: [child],
    });
  });

  it('渡したデータと記録を書き換えない', () => {
    const data = deepFreeze(makeData([child], [e1, e2]));
    const entry = deepFreeze(clone(added));

    addEntry(data, entry);

    expect({ data, entry }).toEqual({ data: makeData([child], [e1, e2]), entry: added });
  });
});

describe('replaceEntry（同じ id の記録を置き換える）', () => {
  const child = makeChild();
  const e1 = makeEntry({ id: 'e1', at: isoAt(2026, 11, 24, 8, 0) });
  const e2 = makeEntry({ id: 'e2', at: isoAt(2026, 11, 24, 12, 0), tempTenths: 372 });
  const e3 = makeEntry({ id: 'e3', at: isoAt(2026, 11, 24, 13, 0), tempTenths: 390 });

  it('同じ id の記録だけが、同じ位置で新しい中身になる', () => {
    const replaced = makeEntry({
      id: 'e2',
      at: isoAt(2026, 11, 24, 12, 30),
      tempTenths: 401,
      antipyretic: 'oral',
      symptoms: ['cough'],
      memo: '直した',
    });

    const result = replaceEntry(makeData([child], [e1, e2, e3]), replaced);

    expect(result).toEqual({ schemaVersion: 1, children: [child], entries: [e1, replaced, e3] });
  });

  it('同じ id の記録が無ければ、何も変わらない', () => {
    const unknown = makeEntry({ id: 'no-such-id', tempTenths: 401 });

    const result = replaceEntry(makeData([child], [e1, e2, e3]), unknown);

    expect(result).toEqual(makeData([child], [e1, e2, e3]));
  });

  it('同じ id の記録が無ければ、渡した data をそのまま（同じ参照で）返す', () => {
    const data = makeData([child], [e1, e2, e3]);

    const result = replaceEntry(data, makeEntry({ id: 'no-such-id', tempTenths: 401 }));

    expect(result).toBe(data);
  });

  it('渡したデータと記録を書き換えない', () => {
    const data = deepFreeze(makeData([child], [e1, e2, e3]));
    const replaced = deepFreeze(makeEntry({ id: 'e2', tempTenths: 401 }));

    replaceEntry(data, replaced);

    expect({ data, replaced }).toEqual({
      data: makeData([child], [e1, e2, e3]),
      replaced: makeEntry({ id: 'e2', tempTenths: 401 }),
    });
  });
});

describe('removeEntry（記録を消す）', () => {
  const child = makeChild();
  const e1 = makeEntry({ id: 'e1', at: isoAt(2026, 11, 24, 8, 0) });
  const e2 = makeEntry({ id: 'e2', at: isoAt(2026, 11, 24, 12, 0), tempTenths: 372 });
  const e3 = makeEntry({ id: 'e3', at: isoAt(2026, 11, 24, 13, 0), tempTenths: 390 });

  it('その id の記録だけが消え、ほかは並びも変わらない', () => {
    const result = removeEntry(makeData([child], [e1, e2, e3]), 'e2');

    expect(result).toEqual({ schemaVersion: 1, children: [child], entries: [e1, e3] });
  });

  it('最後の 1 件を消すと、記録は 0 件になり、子どもは残る', () => {
    const result = removeEntry(makeData([child], [e1]), 'e1');

    expect(result).toEqual({ schemaVersion: 1, children: [child], entries: [] });
  });

  it('その id の記録が無ければ、何も変わらない', () => {
    const result = removeEntry(makeData([child], [e1, e2, e3]), 'no-such-id');

    expect(result).toEqual(makeData([child], [e1, e2, e3]));
  });

  it('渡したデータを書き換えない', () => {
    const data = deepFreeze(makeData([child], [e1, e2, e3]));

    removeEntry(data, 'e2');

    expect(data).toEqual(makeData([child], [e1, e2, e3]));
  });
});

describe('sortEntriesByTime（記録を時刻の順に並べる）', () => {
  it('時刻の昇順に並べて返す', () => {
    const late = makeEntry({ id: 'late', at: isoAt(2026, 11, 24, 20, 0) });
    const early = makeEntry({ id: 'early', at: isoAt(2026, 11, 23, 7, 0) });
    const middle = makeEntry({ id: 'middle', at: isoAt(2026, 11, 24, 9, 0) });

    expect(sortEntriesByTime([late, early, middle])).toEqual([early, middle, late]);
  });

  it('同じ時刻の記録は、元の並び順のまま返す', () => {
    const sameTime = isoAt(2026, 11, 24, 12, 0);
    const later = makeEntry({ id: 'z-later', at: isoAt(2026, 11, 24, 13, 0) });
    const earlier = makeEntry({ id: 'y-earlier', at: isoAt(2026, 11, 24, 11, 0) });
    const tieB = makeEntry({ id: 'b', at: sameTime, tempTenths: 380 });
    const tieA = makeEntry({ id: 'a', at: sameTime, tempTenths: 381 });
    const tieC = makeEntry({ id: 'c', at: sameTime, tempTenths: 382 });

    expect(sortEntriesByTime([later, tieB, tieA, earlier, tieC])).toEqual([earlier, tieB, tieA, tieC, later]);
  });

  it('ミリ秒だけ違う記録も、時刻の順に並べる', () => {
    const second = makeEntry({ id: 'second', at: isoAt(2026, 11, 24, 12, 0, 0, 1) });
    const first = makeEntry({ id: 'first', at: isoAt(2026, 11, 24, 12, 0, 0, 0) });

    expect(sortEntriesByTime([second, first])).toEqual([first, second]);
  });

  it('子どもが違う記録も分けずに、時刻だけで並べる', () => {
    const hanaLate = makeEntry({ id: 'hana-late', childId: 'c2', at: isoAt(2026, 11, 24, 20, 0) });
    const taroEarly = makeEntry({ id: 'taro-early', childId: 'c1', at: isoAt(2026, 11, 24, 8, 0) });
    const hanaMiddle = makeEntry({ id: 'hana-middle', childId: 'c2', at: isoAt(2026, 11, 24, 12, 0) });

    expect(sortEntriesByTime([hanaLate, taroEarly, hanaMiddle])).toEqual([taroEarly, hanaMiddle, hanaLate]);
  });

  it('0 件なら、空の配列を返す', () => {
    expect(sortEntriesByTime([])).toEqual([]);
  });

  it('渡した配列の並びを書き換えない', () => {
    const late = makeEntry({ id: 'late', at: isoAt(2026, 11, 24, 20, 0) });
    const early = makeEntry({ id: 'early', at: isoAt(2026, 11, 23, 7, 0) });
    const entries = deepFreeze([late, early]);

    sortEntriesByTime(entries);

    expect(entries).toEqual([late, early]);
  });
});

describe('entriesOfChild（その子の記録を時刻の順で返す）', () => {
  const taro = makeChild({ id: 'c1', name: 'たろう' });
  const hana = makeChild({ id: 'c2', name: 'はな' });

  it('その子の記録だけを、時刻の昇順で返す', () => {
    const late = makeEntry({ id: 'late', childId: 'c1', at: isoAt(2026, 11, 24, 20, 0) });
    const other = makeEntry({ id: 'other', childId: 'c2', at: isoAt(2026, 11, 24, 12, 0) });
    const early = makeEntry({ id: 'early', childId: 'c1', at: isoAt(2026, 11, 23, 7, 0) });
    const middle = makeEntry({ id: 'middle', childId: 'c1', at: isoAt(2026, 11, 24, 9, 0) });
    const data = makeData([taro, hana], [late, other, early, middle]);

    expect(entriesOfChild(data, 'c1')).toEqual([early, middle, late]);
  });

  it('同じ時刻の記録は、元の並び順のまま返す', () => {
    const sameTime = isoAt(2026, 11, 24, 12, 0);
    const later = makeEntry({ id: 'z-later', childId: 'c1', at: isoAt(2026, 11, 24, 13, 0) });
    const tieB = makeEntry({ id: 'b', childId: 'c1', at: sameTime, tempTenths: 380 });
    const tieA = makeEntry({ id: 'a', childId: 'c1', at: sameTime, tempTenths: 381 });
    const tieC = makeEntry({ id: 'c', childId: 'c1', at: sameTime, tempTenths: 382 });
    const data = makeData([taro], [later, tieB, tieA, tieC]);

    expect(entriesOfChild(data, 'c1')).toEqual([tieB, tieA, tieC, later]);
  });

  it('その子の記録が無ければ、空の配列を返す', () => {
    const other = makeEntry({ id: 'other', childId: 'c2' });

    expect(entriesOfChild(makeData([taro, hana], [other]), 'c1')).toEqual([]);
  });

  it('知らない子どもの id を渡すと、空の配列を返す', () => {
    const entry = makeEntry({ id: 'e1', childId: 'c1' });

    expect(entriesOfChild(makeData([taro], [entry]), 'no-such-child')).toEqual([]);
  });

  it('渡したデータの記録の並びを書き換えない', () => {
    const late = makeEntry({ id: 'late', childId: 'c1', at: isoAt(2026, 11, 24, 20, 0) });
    const early = makeEntry({ id: 'early', childId: 'c1', at: isoAt(2026, 11, 23, 7, 0) });
    const data = deepFreeze(makeData([taro], [late, early]));

    entriesOfChild(data, 'c1');

    expect(data.entries).toEqual([late, early]);
  });
});
