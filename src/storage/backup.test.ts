import { describe, expect, it } from 'vitest';
import {
  clone,
  deepFreeze,
  isoAt,
  makeChild,
  makeData,
  makeEntry,
  sortById,
} from '../test/helpers/fixtures';
import {
  backupFileName,
  findSameNameCandidates,
  mergeData,
  parseBackup,
  serializeBackup,
} from './backup';
import type { MergeDecision, MergeResult } from './backup';
import type { Child, Entry } from '../domain/types';

/** 「いま」。2026-12-24(木) 14:40（UTC では 05:40） */
const NOW = new Date(2026, 11, 24, 14, 40);

/** この端末の子ども */
const taro = makeChild({ id: 'c1', name: 'たろう', createdAt: '2026-12-20T00:00:00.000Z' });
const hana = makeChild({ id: 'c2', name: 'はな', createdAt: '2026-12-21T00:00:00.000Z' });
const jiro = makeChild({ id: 'c3', name: 'じろう', createdAt: '2026-12-22T00:00:00.000Z' });
/** まっさらな子（名前が空で、記録を 1 件も持たせない） */
const blank = makeChild({ id: 'c0', name: '', createdAt: '2026-12-19T00:00:00.000Z' });

/** この端末の記録 */
const e1 = makeEntry({ id: 'e1', childId: 'c1', at: isoAt(2026, 11, 22, 8, 0), tempTenths: 385 });
const e2 = makeEntry({ id: 'e2', childId: 'c1', at: isoAt(2026, 11, 23, 8, 0), tempTenths: 372 });
const hanaEntry = makeEntry({ id: 'e-hana', childId: 'c2', at: isoAt(2026, 11, 23, 9, 0), tempTenths: 390 });
const jiroEntry = makeEntry({ id: 'e-jiro', childId: 'c3', at: isoAt(2026, 11, 23, 10, 0), tempTenths: 380 });

/** ファイルの中の子ども（別の端末で作ったので id が違う） */
const fileTaro = makeChild({ id: 'x1', name: 'たろう', createdAt: '2026-12-10T00:00:00.000Z' });
const fileYuki = makeChild({ id: 'x2', name: 'ゆき', createdAt: '2026-12-11T00:00:00.000Z' });
const fileBlank = makeChild({ id: 'x0', name: '', createdAt: '2026-12-09T00:00:00.000Z' });

/** ファイルの中の記録 */
const f1 = makeEntry({ id: 'f1', childId: 'x1', at: isoAt(2026, 11, 24, 7, 0), tempTenths: 401 });
const f2 = makeEntry({
  id: 'f2',
  childId: 'x1',
  at: isoAt(2026, 11, 24, 9, 0),
  tempTenths: null,
  antipyretic: 'oral',
});
const yukiEntry = makeEntry({ id: 'f-yuki', childId: 'x2', at: isoAt(2026, 11, 24, 10, 0), tempTenths: 377 });

describe('serializeBackup（書き出すファイルの中身）', () => {
  const data = makeData([taro, hana], [e1, e2, hanaEntry]);

  it('app・schemaVersion・exportedAt・data を持つ JSON にする', () => {
    const text = serializeBackup(data, NOW);

    expect(JSON.parse(text)).toEqual({
      app: 'netsu-kiroku',
      schemaVersion: 1,
      exportedAt: '2026-12-24T05:40:00.000Z',
      data,
    });
  });

  it('2 文字の字下げで整形した JSON にする', () => {
    const text = serializeBackup(data, NOW);

    expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2));
  });

  it('書き出した文字列は、parseBackup で同じデータとして読める', () => {
    expect(parseBackup(serializeBackup(data, NOW))).toEqual({ ok: true, value: data });
  });

  it('渡したデータを書き換えない', () => {
    const frozen = deepFreeze(clone(data));

    serializeBackup(frozen, NOW);

    expect(frozen).toEqual(data);
  });
});

describe('backupFileName（書き出すファイルの名前）', () => {
  it.each([
    { now: new Date(2026, 11, 24, 14, 32), fileName: 'netsu-kiroku-2026-12-24.json' },
    { now: new Date(2027, 0, 5, 9, 5), fileName: 'netsu-kiroku-2027-01-05.json' },
  ])('ローカルの日付を、月日 2 桁で入れた「$fileName」を返す', ({ now, fileName }) => {
    expect(backupFileName(now)).toBe(fileName);
  });

  it('UTC では前の日になる時刻（0:30）でも、ローカルの日付を使う', () => {
    expect(backupFileName(new Date(2026, 11, 24, 0, 30))).toBe('netsu-kiroku-2026-12-24.json');
  });
});

describe('parseBackup（読み込むファイルを確かめる）', () => {
  const data = makeData([taro], [e1]);

  /** 正しいファイルの中身。上書きで、決まりを 1 つずつ崩す */
  function backupText(overrides: Record<string, unknown> = {}): string {
    return JSON.stringify({
      app: 'netsu-kiroku',
      schemaVersion: 1,
      exportedAt: '2026-12-24T05:40:00.000Z',
      data,
      ...overrides,
    });
  }

  /** プロパティを 1 つ除いた、ファイルの中身 */
  function backupTextWithout(key: string): string {
    const parsed = JSON.parse(backupText()) as Record<string, unknown>;
    delete parsed[key];
    return JSON.stringify(parsed);
  }

  it('正しいファイルは、中のデータを返す', () => {
    expect(parseBackup(backupText())).toEqual({ ok: true, value: data });
  });

  it('data の中の知らないプロパティは落として返す', () => {
    const text = backupText({ data: { ...data, theme: 'dark' } });

    expect(parseBackup(text)).toEqual({ ok: true, value: data });
  });

  it.each([
    { name: '空文字', text: '' },
    { name: '文章', text: 'これはメモです' },
    { name: '途中で切れた JSON', text: '{"app":"netsu-kiroku",' },
    { name: '一重引用符の JSON もどき', text: "{'app':'netsu-kiroku'}" },
  ])('1 段目: $name は JSON として読めないので notJson を返す', ({ text }) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'notJson' });
  });

  it.each([
    { name: '配列', text: '[]' },
    { name: '正しい中身を包んだ配列', text: `[${backupText()}]` },
    { name: '数', text: '123' },
    { name: '文字列', text: '"netsu-kiroku"' },
    { name: 'null', text: 'null' },
    { name: '真偽値', text: 'true' },
  ])('2 段目: JSON でも$nameは、配列でないオブジェクトではないので wrongShape を返す', ({ text }) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it.each([
    { name: 'app が無い', text: backupTextWithout('app') },
    { name: 'app が別のアプリの名前', text: backupText({ app: 'other-app' }) },
    { name: 'app が大文字まじり', text: backupText({ app: 'Netsu-Kiroku' }) },
    { name: 'app が null', text: backupText({ app: null }) },
  ])('3 段目: $name と wrongShape を返す', ({ text }) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it('3 段目は 4 段目より先: app が違えば、外側の schemaVersion が 2 でも wrongShape を返す', () => {
    const text = backupText({ app: 'other-app', schemaVersion: 2 });

    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it.each([
    { name: '無い', text: backupTextWithout('schemaVersion') },
    { name: '文字列の "1"', text: backupText({ schemaVersion: '1' }) },
    { name: '文字列の "2"', text: backupText({ schemaVersion: '2' }) },
    { name: 'null', text: backupText({ schemaVersion: null }) },
    { name: '整数でない 1.5', text: backupText({ schemaVersion: 1.5 }) },
    { name: '整数でない 2.5', text: backupText({ schemaVersion: 2.5 }) },
    { name: '0', text: backupText({ schemaVersion: 0 }) },
    { name: '-1', text: backupText({ schemaVersion: -1 }) },
  ])('4 段目: 外側の schemaVersion が $name なら wrongShape を返す', ({ text }) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it.each([
    { name: '2', schemaVersion: 2 },
    { name: '3', schemaVersion: 3 },
    { name: '100', schemaVersion: 100 },
  ])('4 段目: 外側の schemaVersion が $name なら newerVersion を返す', ({ schemaVersion }) => {
    expect(parseBackup(backupText({ schemaVersion }))).toEqual({ ok: false, error: 'newerVersion' });
  });

  it('4 段目は 5 段目より先: 外側の schemaVersion が 2 なら、data が無くても newerVersion を返す', () => {
    const parsed = JSON.parse(backupText({ schemaVersion: 2 })) as Record<string, unknown>;
    delete parsed.data;

    expect(parseBackup(JSON.stringify(parsed))).toEqual({ ok: false, error: 'newerVersion' });
  });

  it('4 段目は 6 段目より先: 外側の schemaVersion が 2 なら、data の形が違っても newerVersion を返す', () => {
    const text = backupText({ schemaVersion: 2, data: { kids: [] } });

    expect(parseBackup(text)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it('4 段目は 6 段目より先: 外側の schemaVersion が文字列なら、data の版が 2 でも wrongShape を返す', () => {
    const text = backupText({ schemaVersion: '1', data: { ...data, schemaVersion: 2 } });

    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it.each([
    { name: 'data が無い', text: backupTextWithout('data') },
    { name: 'data が null', text: backupText({ data: null }) },
  ])('5 段目: $name と wrongShape を返す', ({ text }) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'wrongShape' });
  });

  it.each([
    { name: 'data が文字列', bad: 'たろう' },
    { name: 'data が配列', bad: [] },
    { name: 'data の children が 0 人', bad: { ...data, children: [] } },
    { name: 'data の記録の体温が範囲の外', bad: { ...data, entries: [{ ...e1, tempTenths: 999 }] } },
    { name: 'data の記録の childId が children に無い', bad: { ...data, entries: [{ ...e1, childId: 'c9' }] } },
    { name: 'data の schemaVersion が無い', bad: { children: data.children, entries: data.entries } },
  ])('6 段目: $name と、parseAppData のとおり wrongShape を返す', ({ bad }) => {
    expect(parseBackup(backupText({ data: bad }))).toEqual({ ok: false, error: 'wrongShape' });
  });

  it('6 段目: 外側の版が 1 でも、data の schemaVersion が 2 なら newerVersion を返す', () => {
    const text = backupText({ data: { ...data, schemaVersion: 2 } });

    expect(parseBackup(text)).toEqual({ ok: false, error: 'newerVersion' });
  });
});

describe('findSameNameCandidates（呼び名が同じ子どもの候補）', () => {
  it('id が違い、名前が同じ子どもを候補にする', () => {
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData([fileTaro], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'たろう' },
    ]);
  });

  it('id が同じ子どもは、名前が同じでも候補にしない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([taro], [e1, makeEntry({ id: 'f1', childId: 'c1' })]);

    expect(findSameNameCandidates(current, incoming)).toEqual([]);
  });

  it('名前が違う子どもは候補にしない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    expect(findSameNameCandidates(current, incoming)).toEqual([]);
  });

  it('同じ名前の子がこの端末に 2 人いれば、並びが先の子を対応先にする', () => {
    const secondTaro = makeChild({ id: 'c9', name: 'たろう' });
    const current = makeData([hana, taro, secondTaro], [hanaEntry, e1]);
    const incoming = makeData([fileTaro], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'たろう' },
    ]);
  });

  it('候補が 2 人いれば、ファイルの中の並び順で返す', () => {
    const fileHana = makeChild({ id: 'x9', name: 'はな' });
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData(
      [fileHana, fileTaro],
      [makeEntry({ id: 'f-hana', childId: 'x9' }), f1],
    );

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x9', currentChildId: 'c2', displayName: 'はな' },
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'たろう' },
    ]);
  });

  it('名前が空の子ども同士は、画面に出る名前（こども n）が同じなら候補にする', () => {
    const currentNoName = makeChild({ id: 'c1', name: '' });
    const fileNoName = makeChild({ id: 'x1', name: '' });
    const current = makeData([currentNoName], [e1]);
    const incoming = makeData([fileNoName], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'こども 1' },
    ]);
  });

  it('名前が「こども 1」の子どもと、名前が空で 1 番目の子どもは、画面に出る名前が同じなので候補にする', () => {
    const currentNoName = makeChild({ id: 'c1', name: '' });
    const fileNamed = makeChild({ id: 'x1', name: 'こども 1' });
    const current = makeData([currentNoName], [e1]);
    const incoming = makeData([fileNamed], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'こども 1' },
    ]);
  });

  it('この端末のまっさらな子を除いた後の並びで、この端末の「こども n」を数える', () => {
    // 除く前は c0 が「こども 1」、c1 が「こども 2」。除いた後は c1 が「こども 1」
    const currentNoName = makeChild({ id: 'c1', name: '' });
    const fileNoName = makeChild({ id: 'x1', name: '' });
    const current = makeData([blank, currentNoName], [e1]);
    const incoming = makeData([fileNoName], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'こども 1' },
    ]);
  });

  it('この端末にまっさらな子しかいなければ、候補は無い', () => {
    const fileNoName = makeChild({ id: 'x1', name: '' });
    const current = makeData([blank]);
    const incoming = makeData([fileNoName], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([]);
  });

  it('ファイルの中のまっさらな子は候補にせず、ファイルの中の「こども n」は元の並びで数える', () => {
    // ファイルの中: x0 はまっさらで「こども 1」、x1 は記録があり「こども 2」
    const fileNoName = makeChild({ id: 'x1', name: '' });
    const currentFirst = makeChild({ id: 'c1', name: '' });
    const currentSecond = makeChild({ id: 'c2', name: '' });
    const current = makeData([currentFirst, currentSecond], [e1, hanaEntry]);
    const incoming = makeData([fileBlank, fileNoName], [f1]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c2', displayName: 'こども 2' },
    ]);
  });

  it('名前があって記録が 0 件の子どもは、まっさらな子ではないので候補になる', () => {
    const current = makeData([taro]);
    const incoming = makeData([fileTaro]);

    expect(findSameNameCandidates(current, incoming)).toEqual([
      { incomingChildId: 'x1', currentChildId: 'c1', displayName: 'たろう' },
    ]);
  });

  it('渡したデータを書き換えない', () => {
    const current = deepFreeze(makeData([blank, taro], [e1]));
    const incoming = deepFreeze(makeData([fileBlank, fileTaro], [f1]));

    findSameNameCandidates(current, incoming);

    expect({ current, incoming }).toEqual({
      current: makeData([blank, taro], [e1]),
      incoming: makeData([fileBlank, fileTaro], [f1]),
    });
  });
});


/** 記録の並びは契約書で決めていないので、id の順にそろえてから比べる（子どもの並びはそのまま比べる） */
function normalize(result: MergeResult): MergeResult {
  return result.ok
    ? { ...result, data: { ...result.data, entries: sortById(result.data.entries) } }
    : result;
}

/** 足せたときに返るはずの結果（記録は id の順にそろえる） */
function merged(children: Child[], entries: Entry[], added: number, skipped: number): MergeResult {
  return {
    ok: true,
    data: { schemaVersion: 1, children, entries: sortById(entries) },
    added,
    skipped,
  };
}

describe('mergeData（決まり 2: 子どもの対応）', () => {
  it('id がこの端末に無い子どもは、新しい子として後ろに足し、記録も足す', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1, yukiEntry], 1, 0));
  });

  it('新しい子が 2 人いれば、この端末の子の後ろに、ファイルの中の順で並ぶ', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileYuki, fileTaro], [yukiEntry, f1]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki, fileTaro], [e1, yukiEntry, f1], 2, 0));
  });

  it('id が同じ子どもは同じ子として扱い、名前と作った日時はこの端末のものを保つ', () => {
    const renamedElsewhere = makeChild({ id: 'c1', name: 'タロウ', createdAt: '2026-12-01T00:00:00.000Z' });
    const incomingEntry = makeEntry({ id: 'f1', childId: 'c1', at: isoAt(2026, 11, 24, 7, 0) });
    const current = makeData([taro], [e1]);
    const incoming = makeData([renamedElsewhere], [incomingEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro], [e1, incomingEntry], 1, 0));
  });

  it('sameChild に載せた子どもは足さず、その記録は対応先の子の id に書き換えて足す', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileTaro], [f1, f2]);

    const result = mergeData(current, incoming, { x1: 'c1' });

    expect(normalize(result)).toEqual(
      merged([taro], [e1, { ...f1, childId: 'c1' }, { ...f2, childId: 'c1' }], 2, 0),
    );
  });

  it('sameChild に載せなければ、名前が同じでも別の子として足し、記録の childId はそのままになる', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileTaro], [e1, f1], 1, 0));
  });

  it('同じ子・対応づけた子・新しい子が混ざっていても、それぞれの決まりで足す', () => {
    const incomingHanaEntry = makeEntry({ id: 'f-hana', childId: 'c2', at: isoAt(2026, 11, 24, 6, 0) });
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData([hana, fileTaro, fileYuki], [incomingHanaEntry, f1, yukiEntry]);

    const result = mergeData(current, incoming, { x1: 'c1' });

    expect(normalize(result)).toEqual(
      merged(
        [taro, hana, fileYuki],
        [e1, hanaEntry, incomingHanaEntry, { ...f1, childId: 'c1' }, yukiEntry],
        3,
        0,
      ),
    );
  });
});

describe('mergeData（決まり 3: 子どもは 3 人まで）', () => {
  const threeChildren = makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry]);

  it('3 人いる所へ新しい子が 1 人来ると、tooManyChildren だけを返す', () => {
    const incoming = makeData([fileYuki], [yukiEntry]);

    expect(mergeData(threeChildren, incoming)).toEqual({ ok: false, error: 'tooManyChildren' });
  });

  it('2 人いる所へ新しい子が 2 人来ると、tooManyChildren を返す', () => {
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData([fileTaro, fileYuki], [f1, yukiEntry]);

    expect(mergeData(current, incoming)).toEqual({ ok: false, error: 'tooManyChildren' });
  });

  it('2 人いる所へ新しい子が 1 人来ると、ちょうど 3 人になって足せる', () => {
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, fileYuki], [e1, hanaEntry, yukiEntry], 1, 0),
    );
  });

  it('3 人いても、ファイルの中の子が全員この端末と同じ id なら足せる', () => {
    const incomingEntry = makeEntry({ id: 'f1', childId: 'c3', at: isoAt(2026, 11, 24, 7, 0) });
    const incoming = makeData([taro, hana, jiro], [e1, incomingEntry]);

    const result = mergeData(threeChildren, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, jiro], [e1, hanaEntry, jiroEntry, incomingEntry], 1, 1),
    );
  });

  it('3 人いても、新しい子を sameChild でこの端末の子に対応づければ足せる', () => {
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(threeChildren, incoming, { x1: 'c1' });

    expect(normalize(result)).toEqual(
      merged([taro, hana, jiro], [e1, hanaEntry, jiroEntry, { ...f1, childId: 'c1' }], 1, 0),
    );
  });

  it('3 人を超えて読み込めないとき、渡したデータは何も変わらない', () => {
    const current = deepFreeze(clone(threeChildren));
    const incoming = deepFreeze(makeData([fileYuki], [yukiEntry]));

    mergeData(current, incoming);

    expect({ current, incoming }).toEqual({
      current: threeChildren,
      incoming: makeData([fileYuki], [yukiEntry]),
    });
  });
});

describe('mergeData（決まり 4: 記録の足し方と数え方）', () => {
  it('id がこの端末にある記録は飛ばして skipped に数え、無い記録だけを足して added に数える', () => {
    const e3 = makeEntry({ id: 'e3', childId: 'c1', at: isoAt(2026, 11, 24, 8, 0), tempTenths: 366 });
    const current = makeData([taro], [e1, e2]);
    const incoming = makeData([taro], [e1, e2, e3]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro], [e1, e2, e3], 1, 2));
  });

  it('同じ id の記録の中身がファイルの側で違っていても、この端末の中身を保つ', () => {
    const editedElsewhere = { ...e1, tempTenths: 400, memo: '別の端末で直した' };
    const current = makeData([taro], [e1]);
    const incoming = makeData([taro], [editedElsewhere]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro], [e1], 0, 1));
  });

  it('同じファイルを読み込む 1 回目は、この端末に無い記録だけを足す', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([taro, fileYuki], [e1, e2, yukiEntry]);

    const first = mergeData(current, incoming);

    expect(normalize(first)).toEqual(merged([taro, fileYuki], [e1, e2, yukiEntry], 2, 1));
  });

  it('同じファイルを 2 回読み込んでも、2 回目は 1 件も足さず、二重にならない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([taro, fileYuki], [e1, e2, yukiEntry]);
    const first = mergeData(current, incoming);

    const second = mergeData(first.ok ? first.data : current, incoming);

    expect(normalize(second)).toEqual(merged([taro, fileYuki], [e1, e2, yukiEntry], 0, 3));
  });

  it('sameChild で対応づけて読み込んだ後、同じファイルを同じ対応でもう一度読み込んでも、二重にならない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileTaro], [f1, f2]);
    const decision: MergeDecision = { x1: 'c1' };
    const first = mergeData(current, incoming, decision);

    const second = mergeData(first.ok ? first.data : current, incoming, decision);

    expect(normalize(second)).toEqual(
      merged([taro], [e1, { ...f1, childId: 'c1' }, { ...f2, childId: 'c1' }], 0, 2),
    );
  });

  it('記録が 0 件のファイルを読み込むと、子どもだけを足し、added も skipped も 0 になる', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileYuki]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1], 0, 0));
  });
});

describe('mergeData（決まり 5: この端末の子ども・記録は消さない、書き換えない）', () => {
  it('ファイルに載っていないこの端末の子どもと記録は、そのまま残る', () => {
    const current = makeData([taro, hana], [e1, e2, hanaEntry]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, fileYuki], [e1, e2, hanaEntry, yukiEntry], 1, 0),
    );
  });

  it('渡した current・incoming・sameChild を書き換えない', () => {
    const current = deepFreeze(makeData([blank, taro], [e1, e2]));
    const incoming = deepFreeze(makeData([fileBlank, fileTaro, fileYuki], [f1, f2, yukiEntry]));
    const decision = deepFreeze<MergeDecision>({ x1: 'c1' });

    mergeData(current, incoming, decision);

    expect({ current, incoming, decision }).toEqual({
      current: makeData([blank, taro], [e1, e2]),
      incoming: makeData([fileBlank, fileTaro, fileYuki], [f1, f2, yukiEntry]),
      decision: { x1: 'c1' },
    });
  });
});

describe('mergeData（決まり 1・§9-6: まっさらな子）', () => {
  it('この端末のまっさらな子（最初の 1 人）は取り除き、ファイルの中の子どもだけになる', () => {
    const current = makeData([blank]);
    const incoming = makeData([fileTaro], [f1, f2]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([fileTaro], [f1, f2], 2, 0));
  });

  it('この端末のまっさらな子は、ほかに子どもがいても取り除く', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1, yukiEntry], 1, 0));
  });

  it('まっさらな子を含めて 3 人いる所へ新しい子が 1 人来ても、取り除いた後で 3 人なので足せる', () => {
    const current = makeData([blank, taro, hana], [e1, hanaEntry]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, fileYuki], [e1, hanaEntry, yukiEntry], 1, 0),
    );
  });

  it('名前が空でも記録がある子どもは、まっさらな子ではないので残す', () => {
    const noNameWithEntry = makeChild({ id: 'c0', name: '' });
    const itsEntry = makeEntry({ id: 'e0', childId: 'c0', at: isoAt(2026, 11, 22, 7, 0) });
    const current = makeData([noNameWithEntry], [itsEntry]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([noNameWithEntry, fileYuki], [itsEntry, yukiEntry], 1, 0),
    );
  });

  it('名前があって記録が 0 件の子どもは、まっさらな子ではないので残す', () => {
    const current = makeData([taro]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [yukiEntry], 1, 0));
  });

  it('ファイルの中のまっさらな子は足さない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileBlank, fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1, yukiEntry], 1, 0));
  });

  it('2 人いる所へ、まっさらな子 1 人と新しい子 1 人のファイルが来ても、3 人なので足せる', () => {
    const current = makeData([taro, hana], [e1, hanaEntry]);
    const incoming = makeData([fileBlank, fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, fileYuki], [e1, hanaEntry, yukiEntry], 1, 0),
    );
  });

  it('新しく足す子が 0 人で、足す記録も 0 件なら、current をそのまま返す（まっさらな子も残し、飛ばした件数は数える）', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([taro], [e1]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({ ok: true, data: makeData([blank, taro], [e1]), added: 0, skipped: 1 });
  });

  it('ファイルの中がまっさらな子だけなら、足すものが無いので current をそのまま返す（まっさらな子も残す）', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([fileBlank]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({ ok: true, data: makeData([blank, taro], [e1]), added: 0, skipped: 0 });
  });

  it('足す記録が 0 件でも、新しく足す子が 1 人いれば、この端末のまっさらな子は取り除く', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([fileYuki]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1], 0, 0));
  });

  it('新しく足す子が 0 人でも、足す記録が 1 件あれば、この端末のまっさらな子は取り除く', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([taro], [e1, e2]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro], [e1, e2], 1, 1));
  });

  it('この端末もファイルもまっさらな子だけなら、current をそのまま返し、added も skipped も 0 になる', () => {
    const current = makeData([blank]);
    const incoming = makeData([fileBlank]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({ ok: true, data: makeData([blank]), added: 0, skipped: 0 });
  });
});

describe('mergeData（§9-9 B: 記録が全部もう端末にある新しい子は足さない）', () => {
  /** ファイルの記録 f1・f2 を、対応づけ（x1 → c1）で読み込み済みの端末 */
  const f1OnTaro = { ...f1, childId: 'c1' };
  const f2OnTaro = { ...f2, childId: 'c1' };

  it('対応づけて読み込んだ後、同じファイルを対応なしで読み込んでも、子どもは増えず、current をそのまま返す', () => {
    const current = makeData([taro], [e1, f1OnTaro, f2OnTaro]);
    const incoming = makeData([fileTaro], [f1, f2]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({
      ok: true,
      data: makeData([taro], [e1, f1OnTaro, f2OnTaro]),
      added: 0,
      skipped: 2,
    });
  });

  it('名前が空の新しい子でも、記録が全部もう端末にあれば足さない', () => {
    const fileNoName = makeChild({ id: 'x1', name: '' });
    const current = makeData([taro], [e1, f1OnTaro]);
    const incoming = makeData([fileNoName], [f1]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({ ok: true, data: makeData([taro], [e1, f1OnTaro]), added: 0, skipped: 1 });
  });

  it('同じ id の記録が、端末のほかの子（はな）に付いていても「もう端末にある」と数え、新しい子を足さない', () => {
    const f1OnHana = { ...f1, childId: 'c2' };
    const current = makeData([taro, hana], [e1, hanaEntry, f1OnHana]);
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({
      ok: true,
      data: makeData([taro, hana], [e1, hanaEntry, f1OnHana]),
      added: 0,
      skipped: 1,
    });
  });

  it('新しい子の記録のうち 1 件でも端末に無ければ、その子を足し、無い記録だけを足す', () => {
    const current = makeData([taro], [e1, f1OnTaro]);
    const incoming = makeData([fileTaro], [f1, f2]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileTaro], [e1, f1OnTaro, f2], 1, 1));
  });

  it('記録が 0 件の、名前のある新しい子は、今までどおり足す', () => {
    const current = makeData([taro], [e1, f1OnTaro]);
    const incoming = makeData([fileTaro]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(merged([taro, fileTaro], [e1, f1OnTaro], 0, 0));
  });

  it('3 人いる所へ、記録が全部もう端末にある新しい子が来ても、足さないので tooManyChildren にならない', () => {
    const current = makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry, f1OnTaro]);
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(current, incoming);

    expect(result).toEqual({
      ok: true,
      data: makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry, f1OnTaro]),
      added: 0,
      skipped: 1,
    });
  });

  it('2 人いる所へ、足さない子 1 人と足す子 1 人が来ると、除いた後で 3 人なので足せる', () => {
    const current = makeData([taro, hana], [e1, hanaEntry, f1OnTaro]);
    const incoming = makeData([fileTaro, fileYuki], [f1, yukiEntry]);

    const result = mergeData(current, incoming);

    expect(normalize(result)).toEqual(
      merged([taro, hana, fileYuki], [e1, hanaEntry, f1OnTaro, yukiEntry], 1, 1),
    );
  });

  it('3 人いる所へ、足さない子 1 人と足す子 1 人が来ると、除いた後でも 4 人なので tooManyChildren を返す', () => {
    const current = makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry, f1OnTaro]);
    const incoming = makeData([fileTaro, fileYuki], [f1, yukiEntry]);

    expect(mergeData(current, incoming)).toEqual({ ok: false, error: 'tooManyChildren' });
  });

  it('3 人いる所へ、記録が 0 件の名前のある新しい子が来ると、足す子なので tooManyChildren を返す', () => {
    const current = makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry]);
    const incoming = makeData([fileTaro]);

    expect(mergeData(current, incoming)).toEqual({ ok: false, error: 'tooManyChildren' });
  });
});

describe('mergeData（§9-6: sameChild の対応先が使えないとき）', () => {
  it('対応先がこの端末に無い id なら、その対応を無視して新しい子として足す', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(current, incoming, { x1: 'no-such-child' });

    expect(normalize(result)).toEqual(merged([taro, fileTaro], [e1, f1], 1, 0));
  });

  it('対応先が取り除いたまっさらな子の id なら、その対応を無視して新しい子として足す', () => {
    const current = makeData([blank, taro], [e1]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming, { x2: 'c0' });

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1, yukiEntry], 1, 0));
  });

  it('対応を無視して足した結果が 3 人を超えるなら、tooManyChildren を返す', () => {
    const current = makeData([taro, hana, jiro], [e1, hanaEntry, jiroEntry]);
    const incoming = makeData([fileTaro], [f1]);

    const result = mergeData(current, incoming, { x1: 'no-such-child' });

    expect(result).toEqual({ ok: false, error: 'tooManyChildren' });
  });

  it('ファイルに無い子どもの id が sameChild に載っていても、結果は変わらない', () => {
    const current = makeData([taro], [e1]);
    const incoming = makeData([fileYuki], [yukiEntry]);

    const result = mergeData(current, incoming, { 'not-in-file': 'c1' });

    expect(normalize(result)).toEqual(merged([taro, fileYuki], [e1, yukiEntry], 1, 0));
  });
});
