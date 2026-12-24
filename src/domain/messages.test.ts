import { describe, expect, it } from 'vitest';
import { isoAt, makeEntry } from '../test/helpers/fixtures';
import {
  c1DeleteEntry,
  c2DeleteChild,
  c3SameChild,
  childFallbackName,
  i1Recorded,
  i2Imported,
  sheetOmitted,
} from './messages';

describe('i1Recorded（記録したときの文）', () => {
  it('体温がある記録は「時刻　体温℃ を記録しました」を返す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 24, 14, 32), tempTenths: 385 });

    expect(i1Recorded(entry)).toBe('14:32　38.5℃ を記録しました');
  });

  it('体温の小数が 0 でも、小数 1 桁で出す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 24, 7, 5), tempTenths: 380 });

    expect(i1Recorded(entry)).toBe('07:05　38.0℃ を記録しました');
  });

  it('体温と解熱剤の両方があるときは、体温の文を返す', () => {
    const entry = makeEntry({
      at: isoAt(2026, 11, 24, 14, 32),
      tempTenths: 385,
      antipyretic: 'oral',
      symptoms: ['cough'],
      memo: 'よく寝た',
    });

    expect(i1Recorded(entry)).toBe('14:32　38.5℃ を記録しました');
  });

  it('体温が無く解熱剤（飲み薬）がある記録は「時刻　解熱剤（飲み薬）を記録しました」を返す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 24, 20, 30), tempTenths: null, antipyretic: 'oral' });

    expect(i1Recorded(entry)).toBe('20:30　解熱剤（飲み薬）を記録しました');
  });

  it('体温が無く解熱剤（坐薬）がある記録は「時刻　解熱剤（坐薬）を記録しました」を返す', () => {
    const entry = makeEntry({
      at: isoAt(2026, 11, 24, 20, 30),
      tempTenths: null,
      antipyretic: 'suppository',
      memo: '夜中に起きた',
    });

    expect(i1Recorded(entry)).toBe('20:30　解熱剤（坐薬）を記録しました');
  });

  it('体温も解熱剤も無く症状だけの記録は「時刻　症状・メモを記録しました」を返す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 24, 9, 10), tempTenths: null, symptoms: ['cough'] });

    expect(i1Recorded(entry)).toBe('09:10　症状・メモを記録しました');
  });

  it('体温も解熱剤も無くメモだけの記録は「時刻　症状・メモを記録しました」を返す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 24, 9, 10), tempTenths: null, memo: 'よく寝た' });

    expect(i1Recorded(entry)).toBe('09:10　症状・メモを記録しました');
  });
});

describe('i2Imported（読み込んだときの文）', () => {
  it.each([
    { added: 12, skipped: 0, text: '12 件を足しました。' },
    { added: 0, skipped: 0, text: '0 件を足しました。' },
    { added: 12, skipped: 3, text: '12 件を足しました。3 件は同じ記録なので飛ばしました。' },
    { added: 1, skipped: 1, text: '1 件を足しました。1 件は同じ記録なので飛ばしました。' },
    { added: 0, skipped: 5, text: '0 件を足しました。5 件は同じ記録なので飛ばしました。' },
  ])('足した $added 件・飛ばした $skipped 件のとき「$text」を返す', ({ added, skipped, text }) => {
    expect(i2Imported(added, skipped)).toBe(text);
  });
});

describe('c1DeleteEntry（記録を消す前の文）', () => {
  it('記録の日付と時刻を入れた文を返す', () => {
    const entry = makeEntry({ at: isoAt(2026, 11, 23, 14, 20) });

    expect(c1DeleteEntry(entry)).toBe('12/23(水) 14:20 の記録を消します。元に戻せません。');
  });

  it('月と日は 0 で埋めず、時刻は 2 桁ずつで出す', () => {
    const entry = makeEntry({ at: isoAt(2027, 0, 5, 9, 5), tempTenths: null, memo: 'よく寝た' });

    expect(c1DeleteEntry(entry)).toBe('1/5(火) 09:05 の記録を消します。元に戻せません。');
  });
});

describe('c2DeleteChild（子どもを消す前の文）', () => {
  it.each([
    { displayName: 'たろう', count: 11, text: '「たろう」と、その記録 11 件を消します。元に戻せません。' },
    { displayName: 'こども 1', count: 0, text: '「こども 1」と、その記録 0 件を消します。元に戻せません。' },
    { displayName: 'はな', count: 1, text: '「はな」と、その記録 1 件を消します。元に戻せません。' },
  ])('「$displayName」・$count 件のとき「$text」を返す', ({ displayName, count, text }) => {
    expect(c2DeleteChild(displayName, count)).toBe(text);
  });
});

describe('c3SameChild（呼び名が同じ子どもを聞く文）', () => {
  it.each([
    { displayName: 'たろう', text: 'ファイルの中の「たろう」は、この端末の「たろう」と同じ子ですか。' },
    { displayName: 'こども 1', text: 'ファイルの中の「こども 1」は、この端末の「こども 1」と同じ子ですか。' },
  ])('「$displayName」を 2 か所に入れた文を返す', ({ displayName, text }) => {
    expect(c3SameChild(displayName)).toBe(text);
  });
});

describe('childFallbackName（名前が空の子どもの呼び方）', () => {
  it.each([
    { n: 1, text: 'こども 1' },
    { n: 2, text: 'こども 2' },
    { n: 3, text: 'こども 3' },
  ])('$n を渡すと「$text」を返す（間は半角スペース 1 つ）', ({ n, text }) => {
    expect(childFallbackName(n)).toBe(text);
  });
});

describe('sheetOmitted（一覧に入りきらなかった件数の文）', () => {
  it.each([
    { n: 3, text: 'ほか 3 件（これより前の記録）' },
    { n: 1, text: 'ほか 1 件（これより前の記録）' },
    { n: 12, text: 'ほか 12 件（これより前の記録）' },
  ])('$n を渡すと「$text」を返す', ({ n, text }) => {
    expect(sheetOmitted(n)).toBe(text);
  });
});
