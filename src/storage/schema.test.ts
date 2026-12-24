import { describe, expect, it } from 'vitest';
import { clone, deepFreeze } from '../test/helpers/fixtures';
import { parseAppData } from './schema';

type Raw = Record<string, unknown>;

/** 決まりをすべて満たす子ども */
const VALID_CHILD: Raw = { id: 'c1', name: 'たろう', createdAt: '2026-12-20T00:00:00.000Z' };

/** 決まりをすべて満たす記録 */
const VALID_ENTRY: Raw = {
  id: 'e1',
  childId: 'c1',
  at: '2026-12-24T05:32:00.000Z',
  tempTenths: 385,
  antipyretic: null,
  symptoms: ['cough'],
  memo: 'よく寝た',
};

/** 子ども 1 人・記録 0 件の素の値。子どもの決まりを 1 つだけ崩すときの土台 */
function dataWithChild(child: unknown): Raw {
  return { schemaVersion: 1, children: [child], entries: [] };
}

/** 子ども 1 人・記録 1 件の素の値。記録の決まりを 1 つだけ崩すときの土台 */
function dataWithEntry(entry: unknown): Raw {
  return { schemaVersion: 1, children: [VALID_CHILD], entries: [entry] };
}

/** Date として読めても、Date#toISOString の形ではない日時 */
const NOT_ISO_FORMS = [
  { name: '年だけ', value: '2026' },
  { name: '日付だけ', value: '2026-12-24' },
  { name: '月/日/年 時:分', value: '12/24/2026 10:00' },
  { name: 'ミリ秒なし', value: '2026-12-24T05:32:00Z' },
  { name: '秒なし', value: '2026-12-24T05:32Z' },
  { name: '+09:00 の時差つき', value: '2026-12-24T14:32:00.000+09:00' },
  { name: 'Z なし（ローカル時刻の形）', value: '2026-12-24T14:32:00.000' },
  { name: 'Date#toString の形', value: 'Thu Dec 24 2026 14:32:00 GMT+0900' },
  { name: '無い日付（2 月 30 日）', value: '2026-02-30T00:00:00.000Z' },
  { name: '前に空白', value: ' 2026-12-24T05:32:00.000Z' },
];

/** 制御文字（U+0000〜U+001F と U+007F）の代表 */
const CONTROL_CHARS = [
  { name: 'U+0000', char: '\u0000' },
  { name: 'U+0001', char: '\u0001' },
  { name: 'タブ U+0009', char: '\t' },
  { name: '改行 U+000A', char: '\n' },
  { name: '復帰 U+000D', char: '\r' },
  { name: 'U+001F', char: '\u001f' },
  { name: 'U+007F', char: '\u007f' },
];

/** プロパティを 1 つ除いた写し */
function omit(source: Raw, key: string): Raw {
  const copy: Raw = { ...source };
  delete copy[key];
  return copy;
}

describe('parseAppData（正しい形）', () => {
  it('決まりをすべて満たす値は、同じ中身の AppData として返す', () => {
    const result = parseAppData(dataWithEntry(VALID_ENTRY));

    expect(result).toEqual({
      ok: true,
      value: {
        schemaVersion: 1,
        children: [{ id: 'c1', name: 'たろう', createdAt: '2026-12-20T00:00:00.000Z' }],
        entries: [
          {
            id: 'e1',
            childId: 'c1',
            at: '2026-12-24T05:32:00.000Z',
            tempTenths: 385,
            antipyretic: null,
            symptoms: ['cough'],
            memo: 'よく寝た',
          },
        ],
      },
    });
  });

  it('記録が 0 件の値は通る', () => {
    const result = parseAppData(dataWithChild(VALID_CHILD));

    expect(result).toEqual({
      ok: true,
      value: { schemaVersion: 1, children: [VALID_CHILD], entries: [] },
    });
  });

  it('知らないプロパティは、いちばん外・子ども・記録のどこにあっても落とす', () => {
    const raw = {
      schemaVersion: 1,
      exportedBy: 'someone',
      children: [{ ...VALID_CHILD, color: 'red' }],
      entries: [{ ...VALID_ENTRY, weight: 12.3 }],
    };

    const result = parseAppData(raw);

    expect(result).toEqual({
      ok: true,
      value: { schemaVersion: 1, children: [VALID_CHILD], entries: [VALID_ENTRY] },
    });
  });

  it('子どもが 4 人いても通る（人数の上限はここでは見ない）', () => {
    const children = ['c1', 'c2', 'c3', 'c4'].map((id) => ({ ...VALID_CHILD, id }));

    const result = parseAppData({ schemaVersion: 1, children, entries: [] });

    expect(result).toEqual({ ok: true, value: { schemaVersion: 1, children, entries: [] } });
  });

  it('子ども・記録・症状の並びを変えずに返す', () => {
    const children = [
      { ...VALID_CHILD, id: 'z-child' },
      { ...VALID_CHILD, id: 'a-child' },
    ];
    const entries = [
      { ...VALID_ENTRY, id: 'z-entry', childId: 'a-child', at: '2026-12-24T09:00:00.000Z' },
      {
        ...VALID_ENTRY,
        id: 'a-entry',
        childId: 'z-child',
        at: '2026-12-22T09:00:00.000Z',
        symptoms: ['fatigue', 'cough'],
      },
    ];

    const result = parseAppData({ schemaVersion: 1, children, entries });

    expect(result).toEqual({ ok: true, value: { schemaVersion: 1, children, entries } });
  });

  it.each([
    { name: '名前が空文字の子ども', child: { ...VALID_CHILD, name: '' } },
    { name: '名前がかな 10 文字の子ども', child: { ...VALID_CHILD, name: 'あ'.repeat(10) } },
    { name: '名前が絵文字 10 個（コードポイントで 10）の子ども', child: { ...VALID_CHILD, name: '😀'.repeat(10) } },
    { name: '名前の途中に半角スペース（U+0020）がある子ども', child: { ...VALID_CHILD, name: 'やまだ たろう' } },
    { name: '名前の途中に全角スペースがある子ども', child: { ...VALID_CHILD, name: 'やまだ　たろう' } },
    { name: '名前に ~（U+007E）がある子ども', child: { ...VALID_CHILD, name: 'たろ~う' } },
    {
      name: '作った日時にミリ秒が入っている子ども',
      child: { ...VALID_CHILD, createdAt: '2026-12-31T14:59:59.999Z' },
    },
  ])('$name は通る', ({ child }) => {
    expect(parseAppData(dataWithChild(child))).toEqual({
      ok: true,
      value: { schemaVersion: 1, children: [child], entries: [] },
    });
  });

  it.each([
    { name: '体温が下の端（350）', entry: { ...VALID_ENTRY, tempTenths: 350 } },
    { name: '体温が上の端（420）', entry: { ...VALID_ENTRY, tempTenths: 420 } },
    { name: '体温が null（ほかに中身がある）', entry: { ...VALID_ENTRY, tempTenths: null } },
    { name: '解熱剤が oral', entry: { ...VALID_ENTRY, antipyretic: 'oral' } },
    { name: '解熱剤が suppository', entry: { ...VALID_ENTRY, antipyretic: 'suppository' } },
    { name: '症状が 0 個（ほかに中身がある）', entry: { ...VALID_ENTRY, symptoms: [] } },
    {
      name: '症状が 7 種すべて',
      entry: {
        ...VALID_ENTRY,
        symptoms: ['cough', 'runnyNose', 'soreThroat', 'vomiting', 'diarrhea', 'stomachache', 'fatigue'],
      },
    },
    { name: 'メモが空文字（ほかに中身がある）', entry: { ...VALID_ENTRY, memo: '' } },
    { name: 'メモがかな 40 文字', entry: { ...VALID_ENTRY, memo: 'あ'.repeat(40) } },
    { name: 'メモが絵文字 40 個（コードポイントで 40）', entry: { ...VALID_ENTRY, memo: '😀'.repeat(40) } },
    { name: 'メモの途中に半角スペース（U+0020）', entry: { ...VALID_ENTRY, memo: '朝ごはんを 半分食べた' } },
    { name: 'メモに ~（U+007E）', entry: { ...VALID_ENTRY, memo: '37~38℃ くらい' } },
    { name: '時刻にミリ秒が入っている', entry: { ...VALID_ENTRY, at: '2026-12-24T05:32:45.678Z' } },
    {
      name: '体温だけの記録',
      entry: { ...VALID_ENTRY, tempTenths: 385, antipyretic: null, symptoms: [], memo: '' },
    },
    {
      name: '解熱剤だけの記録',
      entry: { ...VALID_ENTRY, tempTenths: null, antipyretic: 'oral', symptoms: [], memo: '' },
    },
    {
      name: '症状だけの記録',
      entry: { ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: ['cough'], memo: '' },
    },
    {
      name: 'メモだけの記録',
      entry: { ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: [], memo: 'よく寝た' },
    },
  ])('$name は通る', ({ entry }) => {
    expect(parseAppData(dataWithEntry(entry))).toEqual({
      ok: true,
      value: { schemaVersion: 1, children: [VALID_CHILD], entries: [entry] },
    });
  });

  it('渡した値を書き換えない', () => {
    const raw = deepFreeze({
      schemaVersion: 1,
      extra: true,
      children: [{ ...VALID_CHILD, color: 'red' }],
      entries: [{ ...VALID_ENTRY, symptoms: ['fatigue', 'cough'], weight: 12.3 }],
    });
    const before = clone(raw);

    parseAppData(raw);

    expect(raw).toEqual(before);
  });
});

describe('parseAppData（schemaVersion）', () => {
  it.each([
    { name: '2', schemaVersion: 2 },
    { name: '3', schemaVersion: 3 },
    { name: '99', schemaVersion: 99 },
  ])('schemaVersion が $name なら newerVersion を返す', ({ schemaVersion }) => {
    const raw = { ...dataWithEntry(VALID_ENTRY), schemaVersion };

    expect(parseAppData(raw)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it('schemaVersion が 2 なら、ほかの形が今の版と違っていても newerVersion を返す', () => {
    const raw = { schemaVersion: 2, kids: [{ key: 'k1' }], records: [] };

    expect(parseAppData(raw)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it.each([
    { name: 'children が 0 人', raw: { schemaVersion: 2, children: [], entries: [] } },
    { name: 'children が無い', raw: { schemaVersion: 2, entries: [] } },
    { name: 'entries が配列でない', raw: { schemaVersion: 2, children: [VALID_CHILD], entries: 'なし' } },
    {
      name: '記録の体温が範囲の外',
      raw: { ...dataWithEntry({ ...VALID_ENTRY, tempTenths: 999 }), schemaVersion: 2 },
    },
  ])('版の確かめは children / entries より先: schemaVersion が 2 で $name でも newerVersion を返す', ({ raw }) => {
    expect(parseAppData(raw)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it.each([
    { name: '無い', raw: omit(dataWithEntry(VALID_ENTRY), 'schemaVersion') },
    { name: '0', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: 0 } },
    { name: '-1', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: -1 } },
    { name: '文字列の "1"', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: '1' } },
    { name: '文字列の "2"', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: '2' } },
    { name: 'null', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: null } },
    { name: 'NaN', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: Number.NaN } },
    { name: '整数でない 1.5', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: 1.5 } },
    { name: '整数でない 2.5', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: 2.5 } },
    { name: '整数でない 0.5', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: 0.5 } },
    { name: 'Infinity', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: Number.POSITIVE_INFINITY } },
    { name: 'true', raw: { ...dataWithEntry(VALID_ENTRY), schemaVersion: true } },
  ])('schemaVersion が $name なら wrongShape を返す', ({ raw }) => {
    expect(parseAppData(raw)).toEqual({ ok: false, error: 'wrongShape' });
  });
});

describe('parseAppData（いちばん外の形）', () => {
  it.each([
    { name: 'null', value: null },
    { name: 'undefined', value: undefined },
    { name: '文字列', value: 'netsu-kiroku' },
    { name: '数', value: 1 },
    { name: '真偽値', value: true },
    { name: '空の配列', value: [] },
    { name: '空のオブジェクト', value: {} },
  ])('$name を渡すと wrongShape を返す', ({ value }) => {
    expect(parseAppData(value)).toEqual({ ok: false, error: 'wrongShape' });
  });
});

describe('parseAppData（children の決まりを 1 つずつ崩す）', () => {
  it.each([
    { name: 'children が無い', raw: { schemaVersion: 1, entries: [] } },
    { name: 'children が null', raw: { schemaVersion: 1, children: null, entries: [] } },
    { name: 'children がオブジェクト', raw: { schemaVersion: 1, children: { 0: VALID_CHILD }, entries: [] } },
    { name: 'children が文字列', raw: { schemaVersion: 1, children: 'c1', entries: [] } },
    { name: 'children が 0 人', raw: { schemaVersion: 1, children: [], entries: [] } },
    { name: '子どもが null', raw: dataWithChild(null) },
    { name: '子どもが文字列', raw: dataWithChild('c1') },
    { name: '子どもが配列', raw: dataWithChild(['c1', 'たろう']) },
    { name: '子どもの id が無い', raw: dataWithChild(omit(VALID_CHILD, 'id')) },
    { name: '子どもの id が空文字', raw: dataWithChild({ ...VALID_CHILD, id: '' }) },
    { name: '子どもの id が数', raw: dataWithChild({ ...VALID_CHILD, id: 1 }) },
    { name: '子どもの id が null', raw: dataWithChild({ ...VALID_CHILD, id: null }) },
    { name: '子どもの name が無い', raw: dataWithChild(omit(VALID_CHILD, 'name')) },
    { name: '子どもの name が数', raw: dataWithChild({ ...VALID_CHILD, name: 1 }) },
    { name: '子どもの name が null', raw: dataWithChild({ ...VALID_CHILD, name: null }) },
    { name: '子どもの name がかな 11 文字', raw: dataWithChild({ ...VALID_CHILD, name: 'あ'.repeat(11) }) },
    { name: '子どもの name が絵文字 11 個', raw: dataWithChild({ ...VALID_CHILD, name: '😀'.repeat(11) }) },
    { name: '子どもの createdAt が無い', raw: dataWithChild(omit(VALID_CHILD, 'createdAt')) },
    { name: '子どもの createdAt が数', raw: dataWithChild({ ...VALID_CHILD, createdAt: 1766188800000 }) },
    { name: '子どもの createdAt が null', raw: dataWithChild({ ...VALID_CHILD, createdAt: null }) },
    { name: '子どもの createdAt が空文字', raw: dataWithChild({ ...VALID_CHILD, createdAt: '' }) },
    {
      name: '子どもの createdAt が日時として読めない文字列',
      raw: dataWithChild({ ...VALID_CHILD, createdAt: 'きのう' }),
    },
    ...NOT_ISO_FORMS.map(({ name, value }) => ({
      name: `子どもの createdAt が toISOString の形でない（${name}）`,
      raw: dataWithChild({ ...VALID_CHILD, createdAt: value }),
    })),
    { name: '子どもの name の前に半角スペース', raw: dataWithChild({ ...VALID_CHILD, name: ' たろう' }) },
    { name: '子どもの name の後ろに半角スペース', raw: dataWithChild({ ...VALID_CHILD, name: 'たろう ' }) },
    { name: '子どもの name の前に全角スペース', raw: dataWithChild({ ...VALID_CHILD, name: '　たろう' }) },
    { name: '子どもの name の後ろに全角スペース', raw: dataWithChild({ ...VALID_CHILD, name: 'たろう　' }) },
    { name: '子どもの name が空白だけ', raw: dataWithChild({ ...VALID_CHILD, name: '   ' }) },
    ...CONTROL_CHARS.map(({ name, char }) => ({
      name: `子どもの name の途中に制御文字（${name}）`,
      raw: dataWithChild({ ...VALID_CHILD, name: `たろ${char}う` }),
    })),
    {
      name: '子どもの id が重複',
      raw: {
        schemaVersion: 1,
        children: [VALID_CHILD, { ...VALID_CHILD, name: 'はな' }],
        entries: [],
      },
    },
    {
      name: '2 人のうち 1 人だけ決まりから外れる',
      raw: {
        schemaVersion: 1,
        children: [VALID_CHILD, { ...VALID_CHILD, id: 'c2', name: 'あ'.repeat(11) }],
        entries: [],
      },
    },
  ])('$name と wrongShape を返す', ({ raw }) => {
    expect(parseAppData(raw)).toEqual({ ok: false, error: 'wrongShape' });
  });
});

describe('parseAppData（entries の決まりを 1 つずつ崩す）', () => {
  it.each([
    { name: 'entries が無い', raw: { schemaVersion: 1, children: [VALID_CHILD] } },
    { name: 'entries が null', raw: { schemaVersion: 1, children: [VALID_CHILD], entries: null } },
    {
      name: 'entries がオブジェクト',
      raw: { schemaVersion: 1, children: [VALID_CHILD], entries: { 0: VALID_ENTRY } },
    },
    { name: '記録が null', raw: dataWithEntry(null) },
    { name: '記録が文字列', raw: dataWithEntry('e1') },
    { name: '記録の id が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'id')) },
    { name: '記録の id が空文字', raw: dataWithEntry({ ...VALID_ENTRY, id: '' }) },
    { name: '記録の id が数', raw: dataWithEntry({ ...VALID_ENTRY, id: 1 }) },
    { name: '記録の childId が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'childId')) },
    { name: '記録の childId が children に無い id', raw: dataWithEntry({ ...VALID_ENTRY, childId: 'c9' }) },
    { name: '記録の childId が数', raw: dataWithEntry({ ...VALID_ENTRY, childId: 1 }) },
    { name: '記録の at が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'at')) },
    { name: '記録の at が数', raw: dataWithEntry({ ...VALID_ENTRY, at: 1766554320000 }) },
    { name: '記録の at が空文字', raw: dataWithEntry({ ...VALID_ENTRY, at: '' }) },
    { name: '記録の at が日時として読めない文字列', raw: dataWithEntry({ ...VALID_ENTRY, at: 'きのうの夜' }) },
    ...NOT_ISO_FORMS.map(({ name, value }) => ({
      name: `記録の at が toISOString の形でない（${name}）`,
      raw: dataWithEntry({ ...VALID_ENTRY, at: value }),
    })),
    ...CONTROL_CHARS.map(({ name, char }) => ({
      name: `記録の memo の途中に制御文字（${name}）`,
      raw: dataWithEntry({ ...VALID_ENTRY, memo: `朝ごはんを${char}半分食べた` }),
    })),
    { name: '記録の tempTenths が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'tempTenths')) },
    { name: '記録の tempTenths が 349', raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: 349 }) },
    { name: '記録の tempTenths が 421', raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: 421 }) },
    { name: '記録の tempTenths が整数でない（385.5）', raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: 385.5 }) },
    { name: '記録の tempTenths が文字列の "385"', raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: '385' }) },
    { name: '記録の tempTenths が ℃ のままの 38.5', raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: 38.5 }) },
    { name: '記録の antipyretic が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'antipyretic')) },
    { name: '記録の antipyretic が知らない値', raw: dataWithEntry({ ...VALID_ENTRY, antipyretic: 'injection' }) },
    { name: '記録の antipyretic が空文字', raw: dataWithEntry({ ...VALID_ENTRY, antipyretic: '' }) },
    { name: '記録の antipyretic が true', raw: dataWithEntry({ ...VALID_ENTRY, antipyretic: true }) },
    { name: '記録の symptoms が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'symptoms')) },
    { name: '記録の symptoms が null', raw: dataWithEntry({ ...VALID_ENTRY, symptoms: null }) },
    { name: '記録の symptoms が文字列', raw: dataWithEntry({ ...VALID_ENTRY, symptoms: 'cough' }) },
    { name: '記録の symptoms に知らない値', raw: dataWithEntry({ ...VALID_ENTRY, symptoms: ['cough', 'headache'] }) },
    { name: '記録の symptoms に数', raw: dataWithEntry({ ...VALID_ENTRY, symptoms: [1] }) },
    { name: '記録の symptoms に重複', raw: dataWithEntry({ ...VALID_ENTRY, symptoms: ['cough', 'cough'] }) },
    { name: '記録の memo が無い', raw: dataWithEntry(omit(VALID_ENTRY, 'memo')) },
    { name: '記録の memo が数', raw: dataWithEntry({ ...VALID_ENTRY, memo: 1 }) },
    { name: '記録の memo が null', raw: dataWithEntry({ ...VALID_ENTRY, memo: null }) },
    { name: '記録の memo がかな 41 文字', raw: dataWithEntry({ ...VALID_ENTRY, memo: 'あ'.repeat(41) }) },
    { name: '記録の memo が絵文字 41 個', raw: dataWithEntry({ ...VALID_ENTRY, memo: '😀'.repeat(41) }) },
    {
      name: '体温・解熱剤・症状・メモがすべて空の記録',
      raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: [], memo: '' }),
    },
    {
      name: 'メモが半角スペースだけで、ほかも空の記録',
      raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: [], memo: '   ' }),
    },
    {
      name: 'メモが全角スペースだけで、ほかも空の記録',
      raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: [], memo: '　' }),
    },
    {
      name: 'メモがタブと改行だけで、ほかも空の記録',
      raw: dataWithEntry({ ...VALID_ENTRY, tempTenths: null, antipyretic: null, symptoms: [], memo: '\t\n' }),
    },
    {
      name: '記録の id が重複',
      raw: {
        schemaVersion: 1,
        children: [VALID_CHILD],
        entries: [VALID_ENTRY, { ...VALID_ENTRY, tempTenths: 372 }],
      },
    },
    {
      name: '2 件のうち 1 件だけ決まりから外れる',
      raw: {
        schemaVersion: 1,
        children: [VALID_CHILD],
        entries: [VALID_ENTRY, { ...VALID_ENTRY, id: 'e2', tempTenths: 421 }],
      },
    },
  ])('$name と wrongShape を返す', ({ raw }) => {
    expect(parseAppData(raw)).toEqual({ ok: false, error: 'wrongShape' });
  });
});
