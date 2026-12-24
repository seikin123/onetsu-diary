import { describe, expect, it } from 'vitest';
import {
  UUID_V4_PATTERN,
  deepFreeze,
  makeChild,
  makeData,
  makeEntry,
  sequentialIds,
} from '../test/helpers/fixtures';
import {
  addChild,
  childDisplayName,
  createInitialData,
  removeChild,
  renameChild,
} from './children';

/** 「いま」。2026-12-24(木) 14:40（UTC では 05:40） */
const NOW = new Date(2026, 11, 24, 14, 40);
const NOW_ISO = '2026-12-24T05:40:00.000Z';

const taro = makeChild({ id: 'c1', name: 'たろう', createdAt: '2026-12-20T00:00:00.000Z' });
const hana = makeChild({ id: 'c2', name: 'はな', createdAt: '2026-12-21T00:00:00.000Z' });
const jiro = makeChild({ id: 'c3', name: 'じろう', createdAt: '2026-12-22T00:00:00.000Z' });

const taroEntry1 = makeEntry({ id: 'e1', childId: 'c1', tempTenths: 385 });
const taroEntry2 = makeEntry({ id: 'e2', childId: 'c1', tempTenths: 372 });
const hanaEntry = makeEntry({ id: 'e3', childId: 'c2', tempTenths: 390 });

/** 制御文字（U+0000〜U+001F と U+007F）の代表。\r\n のつながりは、名前では決まりが無いので入れない */
const NAME_CONTROL_CHARS = [
  { name: 'U+0000', char: '\u0000' },
  { name: 'U+0001', char: '\u0001' },
  { name: 'タブ U+0009', char: '\t' },
  { name: '改行 U+000A', char: '\n' },
  { name: '復帰 U+000D', char: '\r' },
  { name: 'U+001F', char: '\u001f' },
  { name: 'U+007F', char: '\u007f' },
];

describe('createInitialData（最初のデータ）', () => {
  it('名前が空の子ども 1 人と、記録 0 件のデータを返す', () => {
    const result = createInitialData(NOW, () => 'first-child');

    expect(result).toEqual({
      schemaVersion: 1,
      children: [{ id: 'first-child', name: '', createdAt: NOW_ISO }],
      entries: [],
    });
  });

  it('newId を省くと、子どもの id は UUID v4 の形になる', () => {
    const result = createInitialData(NOW);

    expect(result.children.map((child) => child.id)).toEqual([
      expect.stringMatching(UUID_V4_PATTERN),
    ]);
  });
});

describe('addChild（子どもを足す）', () => {
  it('1 人のデータに足すと、後ろに 2 人目が入る', () => {
    const result = addChild(makeData([taro], [taroEntry1]), 'はな', NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: {
        schemaVersion: 1,
        children: [taro, { id: 'new-child', name: 'はな', createdAt: NOW_ISO }],
        entries: [taroEntry1],
      },
    });
  });

  it('2 人のデータに足すと、3 人目が入る', () => {
    const result = addChild(makeData([taro, hana]), 'じろう', NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: {
        schemaVersion: 1,
        children: [taro, hana, { id: 'new-child', name: 'じろう', createdAt: NOW_ISO }],
        entries: [],
      },
    });
  });

  it('3 人のデータに足そうとすると limitReached を返す', () => {
    const result = addChild(makeData([taro, hana, jiro]), 'しろう', NOW, () => 'new-child');

    expect(result).toEqual({ ok: false, error: 'limitReached' });
  });

  it.each([
    { name: '半角スペース', input: '  はな  ' },
    { name: '全角スペース', input: '　はな　' },
    { name: 'タブと改行', input: '\tはな\n' },
  ])('名前の前後の$nameを除いて入れる', ({ input }) => {
    const result = addChild(makeData([taro]), input, NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: makeData([taro, { id: 'new-child', name: 'はな', createdAt: NOW_ISO }]),
    });
  });

  it.each([
    { name: '空文字', input: '' },
    { name: '空白だけ', input: '   ' },
  ])('名前が$nameでも足せて、名前は空文字になる', ({ input }) => {
    const result = addChild(makeData([taro]), input, NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: makeData([taro, { id: 'new-child', name: '', createdAt: NOW_ISO }]),
    });
  });

  it.each([
    { name: 'かな 10 文字', input: 'あ'.repeat(10), saved: 'あ'.repeat(10) },
    { name: '絵文字 10 個（コードポイントで 10）', input: '😀'.repeat(10), saved: '😀'.repeat(10) },
    { name: '前後の空白を除くと 10 文字', input: ` ${'あ'.repeat(10)} `, saved: 'あ'.repeat(10) },
  ])('名前が$nameなら足せる', ({ input, saved }) => {
    const result = addChild(makeData([taro]), input, NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: makeData([taro, { id: 'new-child', name: saved, createdAt: NOW_ISO }]),
    });
  });

  it.each([
    { name: 'かな 11 文字', input: 'あ'.repeat(11) },
    { name: '絵文字 11 個', input: '😀'.repeat(11) },
    { name: '前後の空白を除いても 11 文字', input: ` ${'あ'.repeat(11)} ` },
  ])('名前が$nameだと nameTooLong を返す', ({ input }) => {
    const result = addChild(makeData([taro]), input, NOW, () => 'new-child');

    expect(result).toEqual({ ok: false, error: 'nameTooLong' });
  });

  it('3 人いて名前も 11 文字のときは、先に確かめる limitReached を返す', () => {
    const result = addChild(makeData([taro, hana, jiro]), 'あ'.repeat(11), NOW, () => 'new-child');

    expect(result).toEqual({ ok: false, error: 'limitReached' });
  });

  it('newId を省くと、足した子どもの id は UUID v4 の形になる', () => {
    const result = addChild(makeData([taro]), 'はな', NOW);

    expect(result).toEqual({
      ok: true,
      value: makeData([
        taro,
        { id: expect.stringMatching(UUID_V4_PATTERN), name: 'はな', createdAt: NOW_ISO },
      ]),
    });
  });

  it('渡したデータを書き換えない', () => {
    const data = deepFreeze(makeData([taro], [taroEntry1]));

    addChild(data, 'はな', NOW, () => 'new-child');

    expect(data).toEqual(makeData([taro], [taroEntry1]));
  });
});

describe('addChild（§9-9 H: 名前の制御文字）', () => {
  it.each([
    ...NAME_CONTROL_CHARS.map(({ name, char }) => ({
      name: `途中に制御文字（${name}）`,
      input: `たろ${char}う`,
      saved: 'たろ う',
    })),
    { name: '途中にタブが 2 つ', input: 'たろ\t\tう', saved: 'たろ  う' },
    { name: '前後にタブと改行', input: '\tたろう\n', saved: 'たろう' },
    { name: '前後に U+0001（空白にしてから、前後の空白として除く）', input: '\u0001たろう\u0001', saved: 'たろう' },
    {
      name: '前後の U+0001 を除くと 10 文字',
      input: `\u0001${'あ'.repeat(10)}\u0001`,
      saved: 'あ'.repeat(10),
    },
    { name: 'タブだけ', input: '\t', saved: '' },
    {
      name: '5 文字 + タブ + 4 文字（置き換えた後でちょうど 10 文字）',
      input: `${'あ'.repeat(5)}\t${'い'.repeat(4)}`,
      saved: `${'あ'.repeat(5)} ${'い'.repeat(4)}`,
    },
    { name: '前後のタブを除くと 10 文字', input: `\t${'あ'.repeat(10)}\t`, saved: 'あ'.repeat(10) },
  ])('名前の$nameは、1 つずつ半角スペースにしてから前後の空白を除いた形で足す', ({ input, saved }) => {
    const result = addChild(makeData([taro]), input, NOW, () => 'new-child');

    expect(result).toEqual({
      ok: true,
      value: makeData([taro, { id: 'new-child', name: saved, createdAt: NOW_ISO }]),
    });
  });

  it('5 文字 + タブ + 5 文字（置き換えた後で 11 文字）は nameTooLong を返す', () => {
    const result = addChild(makeData([taro]), `${'あ'.repeat(5)}\t${'い'.repeat(5)}`, NOW, () => 'new-child');

    expect(result).toEqual({ ok: false, error: 'nameTooLong' });
  });
});

describe('renameChild（§9-9 H: 名前の制御文字）', () => {
  it.each([
    ...NAME_CONTROL_CHARS.map(({ name, char }) => ({
      name: `途中に制御文字（${name}）`,
      input: `はな${char}こ`,
      saved: 'はな こ',
    })),
    { name: '途中にタブが 2 つ', input: 'はな\t\tこ', saved: 'はな  こ' },
    { name: '前後にタブと改行', input: '\tはなこ\n', saved: 'はなこ' },
    { name: '前後に U+0001（空白にしてから、前後の空白として除く）', input: '\u0001はなこ\u0001', saved: 'はなこ' },
    {
      name: '前後の U+0001 を除くと 10 文字',
      input: `\u0001${'あ'.repeat(10)}\u0001`,
      saved: 'あ'.repeat(10),
    },
    { name: 'タブだけ', input: '\t', saved: '' },
    {
      name: '5 文字 + タブ + 4 文字（置き換えた後でちょうど 10 文字）',
      input: `${'あ'.repeat(5)}\t${'い'.repeat(4)}`,
      saved: `${'あ'.repeat(5)} ${'い'.repeat(4)}`,
    },
    { name: '前後のタブを除くと 10 文字', input: `\t${'あ'.repeat(10)}\t`, saved: 'あ'.repeat(10) },
  ])('名前の$nameは、1 つずつ半角スペースにしてから前後の空白を除いた形で入る', ({ input, saved }) => {
    const result = renameChild(makeData([taro, hana]), 'c1', input);

    expect(result).toEqual({
      ok: true,
      value: makeData([{ id: 'c1', name: saved, createdAt: '2026-12-20T00:00:00.000Z' }, hana]),
    });
  });

  it('5 文字 + タブ + 5 文字（置き換えた後で 11 文字）は nameTooLong を返す', () => {
    const result = renameChild(makeData([taro, hana]), 'c1', `${'あ'.repeat(5)}\t${'い'.repeat(5)}`);

    expect(result).toEqual({ ok: false, error: 'nameTooLong' });
  });
});

describe('renameChild（呼び名を変える）', () => {
  it('その子の名前だけが変わり、id・作った日時・並び・記録は変わらない', () => {
    const data = makeData([taro, hana, jiro], [taroEntry1, hanaEntry]);

    const result = renameChild(data, 'c2', 'はなこ');

    expect(result).toEqual({
      ok: true,
      value: {
        schemaVersion: 1,
        children: [taro, { id: 'c2', name: 'はなこ', createdAt: '2026-12-21T00:00:00.000Z' }, jiro],
        entries: [taroEntry1, hanaEntry],
      },
    });
  });

  it.each([
    { name: '前後の半角スペース', input: '  はなこ  ', saved: 'はなこ' },
    { name: '前後の全角スペース', input: '　はなこ　', saved: 'はなこ' },
    { name: '空文字', input: '', saved: '' },
    { name: '空白だけ', input: '   ', saved: '' },
    { name: 'かな 10 文字', input: 'あ'.repeat(10), saved: 'あ'.repeat(10) },
    { name: '絵文字 10 個', input: '😀'.repeat(10), saved: '😀'.repeat(10) },
    { name: '前後の空白を除くと 10 文字', input: ` ${'あ'.repeat(10)} `, saved: 'あ'.repeat(10) },
  ])('$name の名前は、前後の空白を除いた形で入る', ({ input, saved }) => {
    const result = renameChild(makeData([taro, hana]), 'c1', input);

    expect(result).toEqual({
      ok: true,
      value: makeData([{ id: 'c1', name: saved, createdAt: '2026-12-20T00:00:00.000Z' }, hana]),
    });
  });

  it.each([
    { name: 'かな 11 文字', input: 'あ'.repeat(11) },
    { name: '絵文字 11 個', input: '😀'.repeat(11) },
    { name: '前後の空白を除いても 11 文字', input: ` ${'あ'.repeat(11)} ` },
  ])('名前が$nameだと nameTooLong を返す', ({ input }) => {
    const result = renameChild(makeData([taro, hana]), 'c1', input);

    expect(result).toEqual({ ok: false, error: 'nameTooLong' });
  });

  it('その id の子どもがいなければ notFound を返す', () => {
    const result = renameChild(makeData([taro, hana]), 'no-such-child', 'はなこ');

    expect(result).toEqual({ ok: false, error: 'notFound' });
  });

  it('いない子どもに 11 文字の名前を付けようとすると、先に確かめる notFound を返す', () => {
    const result = renameChild(makeData([taro, hana]), 'no-such-child', 'あ'.repeat(11));

    expect(result).toEqual({ ok: false, error: 'notFound' });
  });

  it('渡したデータを書き換えない', () => {
    const data = deepFreeze(makeData([taro, hana], [taroEntry1]));

    renameChild(data, 'c1', 'たろすけ');

    expect(data).toEqual(makeData([taro, hana], [taroEntry1]));
  });
});

describe('removeChild（子どもと、その子の記録を消す）', () => {
  it('その子と、その子の記録だけが消える', () => {
    const data = makeData([taro, hana, jiro], [taroEntry1, hanaEntry, taroEntry2]);

    const result = removeChild(data, 'c1', NOW, () => 'unused');

    expect(result).toEqual({ schemaVersion: 1, children: [hana, jiro], entries: [hanaEntry] });
  });

  it('記録の無い子どもを消しても、ほかの子の記録は変わらない', () => {
    const data = makeData([taro, hana, jiro], [taroEntry1, hanaEntry, taroEntry2]);

    const result = removeChild(data, 'c3', NOW, () => 'unused');

    expect(result).toEqual({
      schemaVersion: 1,
      children: [taro, hana],
      entries: [taroEntry1, hanaEntry, taroEntry2],
    });
  });

  it('最後の 1 人を消すと、名前が空の子どもが 1 人だけいて、記録が 0 件のデータになる', () => {
    const data = makeData([taro], [taroEntry1, taroEntry2]);

    const result = removeChild(data, 'c1', NOW, () => 'fresh-child');

    expect(result).toEqual({
      schemaVersion: 1,
      children: [{ id: 'fresh-child', name: '', createdAt: NOW_ISO }],
      entries: [],
    });
  });

  it('最後の 1 人を消すとき newId を省くと、新しい子どもの id は UUID v4 の形になる', () => {
    const result = removeChild(makeData([taro]), 'c1', NOW);

    expect(result).toEqual({
      schemaVersion: 1,
      children: [{ id: expect.stringMatching(UUID_V4_PATTERN), name: '', createdAt: NOW_ISO }],
      entries: [],
    });
  });

  it('その id の子どもがいなければ、何も変わらない', () => {
    const data = makeData([taro, hana], [taroEntry1, hanaEntry]);

    const result = removeChild(data, 'no-such-child', NOW, () => 'unused');

    expect(result).toEqual(makeData([taro, hana], [taroEntry1, hanaEntry]));
  });

  it('渡したデータを書き換えない', () => {
    const data = deepFreeze(makeData([taro, hana], [taroEntry1, hanaEntry]));

    removeChild(data, 'c1', NOW, sequentialIds('unused'));

    expect(data).toEqual(makeData([taro, hana], [taroEntry1, hanaEntry]));
  });
});

describe('childDisplayName（画面に出す名前）', () => {
  const first = makeChild({ id: 'a', name: '' });
  const second = makeChild({ id: 'b', name: 'はな' });
  const third = makeChild({ id: 'c', name: '' });

  it.each([
    { id: 'a', text: 'こども 1' },
    { id: 'b', text: 'はな' },
    { id: 'c', text: 'こども 3' },
  ])('3 人の中の「$id」は「$text」になる（名前が空なら並び順の番号）', ({ id, text }) => {
    expect(childDisplayName([first, second, third], id)).toBe(text);
  });

  it('名前が空の子どもが 2 番目にいれば「こども 2」になる', () => {
    expect(childDisplayName([second, first], 'a')).toBe('こども 2');
  });

  it('その id の子どもがいなければ、空文字を返す', () => {
    expect(childDisplayName([first, second, third], 'no-such-child')).toBe('');
  });

  it('子どもが 0 人の配列を渡すと、空文字を返す', () => {
    expect(childDisplayName([], 'a')).toBe('');
  });
});
