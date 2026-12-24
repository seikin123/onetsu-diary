import { describe, expect, it } from 'vitest';
import { formatTemperature, parseTemperatureDigits, parseTemperatureText } from './temperature';

/** 35.0〜42.0 の 0.1 刻みすべて（10 倍の整数で 350〜420 の 71 個） */
const ALL_TENTHS = Array.from({ length: 71 }, (_, i) => 350 + i);

/** 小数の計算を通さずに "38.5" の形を作る */
const toText = (tenths: number): string => `${Math.floor(tenths / 10)}.${tenths % 10}`;

describe('parseTemperatureDigits（キー入力の数字列）', () => {
  it.each([
    { digits: '385', value: 385 },
    { digits: '380', value: 380 },
    { digits: '372', value: 372 },
    { digits: '350', value: 350 },
    { digits: '420', value: 420 },
  ])('3 桁の「$digits」を渡すと、10 倍の整数 $value を返す', ({ digits, value }) => {
    expect(parseTemperatureDigits(digits)).toEqual({ ok: true, value });
  });

  it.each([
    { digits: '349' },
    { digits: '421' },
    { digits: '000' },
    { digits: '100' },
    { digits: '999' },
  ])('3 桁でも 350〜420 の外の「$digits」は outOfRange を返す', ({ digits }) => {
    expect(parseTemperatureDigits(digits)).toEqual({ ok: false, error: 'outOfRange' });
  });

  it.each([
    { name: '空文字（0 桁）', digits: '' },
    { name: '1 桁', digits: '3' },
    { name: '2 桁', digits: '38' },
    { name: '4 桁', digits: '3850' },
    { name: '4 桁（先頭 3 桁は範囲の中）', digits: '4200' },
    { name: '英字を含む 3 文字', digits: '38a' },
    { name: '小数点を含む 3 文字', digits: '3.8' },
    { name: '末尾が小数点の 3 文字', digits: '38.' },
    { name: '符号を含む 3 文字', digits: '-38' },
    { name: '空白を含む 3 文字', digits: ' 38' },
    { name: '全角の数字 3 文字', digits: '３８５' },
  ])('$name「$digits」は incomplete を返す', ({ digits }) => {
    expect(parseTemperatureDigits(digits)).toEqual({ ok: false, error: 'incomplete' });
  });

  it('350〜420 のすべての 3 桁を、その整数として読む', () => {
    const results = ALL_TENTHS.map((tenths) => parseTemperatureDigits(String(tenths)));

    expect(results).toEqual(ALL_TENTHS.map((tenths) => ({ ok: true, value: tenths })));
  });
});

describe('parseTemperatureText（編集欄の文字列）', () => {
  it.each([
    { text: '38', value: 380 },
    { text: '38.5', value: 385 },
    { text: '385', value: 385 },
    { text: '37.2', value: 372 },
    { text: '40.0', value: 400 },
  ])('「$text」を渡すと $value を返す', ({ text, value }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: true, value });
  });

  it.each([
    { name: '空文字', text: '' },
    { name: '半角スペースだけ', text: '   ' },
    { name: 'タブと改行だけ', text: '\t\n' },
  ])('$name は、体温なし（null）として読む', ({ text }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: true, value: null });
  });

  it.each([
    { name: '前後の半角スペース', text: '  38.5  ', value: 385 },
    { name: '前後のタブと改行', text: '\t38.5\n', value: 385 },
    { name: '前後の全角スペース', text: '　38.5　', value: 385 },
    { name: '前後の空白と 2 桁', text: ' 38 ', value: 380 },
    { name: '前後の空白と 3 桁', text: ' 385 ', value: 385 },
  ])('$name は除いてから読む', ({ text, value }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: true, value });
  });

  it.each([
    { name: '小数が 2 桁', text: '38.50' },
    { name: '小数点で終わる', text: '38.' },
    { name: '1 桁', text: '4' },
    { name: '全角の数字', text: '３８' },
    { name: '全角の数字と全角の小数点', text: '３８．５' },
    { name: '全角の小数点', text: '38．5' },
    { name: '4 桁', text: '3850' },
    { name: '整数部が 1 桁', text: '3.85' },
    { name: '整数部が 3 桁の小数', text: '385.0' },
    { name: '小数点で始まる', text: '.5' },
    { name: 'カンマ区切り', text: '38,5' },
    { name: '符号つき', text: '-38' },
    { name: '単位つき', text: '38.5℃' },
    { name: '途中に空白', text: '38 .5' },
    { name: '指数の書き方', text: '1e2' },
    { name: '英字', text: 'abc' },
  ])('$name「$text」は invalid を返す', ({ text }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: false, error: 'invalid' });
  });

  it.each([
    { text: '35', value: 350 },
    { text: '35.0', value: 350 },
    { text: '350', value: 350 },
    { text: '42', value: 420 },
    { text: '42.0', value: 420 },
    { text: '420', value: 420 },
  ])('範囲の端の「$text」は $value として読む', ({ text, value }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: true, value });
  });

  it.each([
    { text: '34' },
    { text: '34.9' },
    { text: '349' },
    { text: '42.1' },
    { text: '421' },
    { text: '43' },
    { text: '00' },
    { text: '99.9' },
    { text: '000' },
  ])('形は合っているが範囲の外の「$text」は outOfRange を返す', ({ text }) => {
    expect(parseTemperatureText(text)).toEqual({ ok: false, error: 'outOfRange' });
  });

  it('35.0〜42.0 の 0.1 刻みすべてを、ずれなく 10 倍の整数として読む', () => {
    const results = ALL_TENTHS.map((tenths) => parseTemperatureText(toText(tenths)));

    expect(results).toEqual(ALL_TENTHS.map((tenths) => ({ ok: true, value: tenths })));
  });
});

describe('formatTemperature（10 倍の整数を表示の形にする）', () => {
  it.each([
    { tenths: 385, text: '38.5' },
    { tenths: 380, text: '38.0' },
    { tenths: 372, text: '37.2' },
    { tenths: 350, text: '35.0' },
    { tenths: 420, text: '42.0' },
    { tenths: 401, text: '40.1' },
  ])('$tenths を渡すと「$text」を返す', ({ tenths, text }) => {
    expect(formatTemperature(tenths)).toBe(text);
  });

  it('350〜420 のすべてを、小数 1 桁の形で返す', () => {
    expect(ALL_TENTHS.map((tenths) => formatTemperature(tenths))).toEqual(ALL_TENTHS.map(toText));
  });
});
