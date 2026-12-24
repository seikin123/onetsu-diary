import { TEMP_MAX_TENTHS, TEMP_MIN_TENTHS } from './limits';
import { err, ok, type Result } from './result';

/** 10 倍した体温が、記録できる範囲（35.0〜42.0）に入っているか */
function isInRange(tenths: number): boolean {
  return tenths >= TEMP_MIN_TENTHS && tenths <= TEMP_MAX_TENTHS;
}

/**
 * キー入力の数字列（0〜3 桁）を読む。
 * 3 桁に満たない／数字以外を含む／4 桁以上は 'incomplete'。3 桁で 350〜420 の外は 'outOfRange'。
 * 成功は 10 倍の整数（"385" → 385）。
 */
export function parseTemperatureDigits(digits: string): Result<number, 'incomplete' | 'outOfRange'> {
  if (!/^\d{3}$/.test(digits)) {
    return err('incomplete');
  }
  const tenths = Number(digits);
  return isInRange(tenths) ? ok(tenths) : err('outOfRange');
}

/**
 * 編集欄の文字列を読む。前後の空白は除く。'' は ok(null)。
 * "38"（=380）"38.5"（=385）"385"（=385）の形だけを受け、ほかの形は 'invalid'。
 * 形が合って 350〜420 の外なら 'outOfRange'。
 */
export function parseTemperatureText(text: string): Result<number | null, 'invalid' | 'outOfRange'> {
  const trimmed = text.trim();
  if (trimmed === '') {
    return ok(null);
  }
  let tenths: number;
  const withPoint = /^(\d{2})(?:\.(\d))?$/.exec(trimmed);
  if (withPoint) {
    tenths = Number(withPoint[1]) * 10 + Number(withPoint[2] ?? '0');
  } else if (/^\d{3}$/.test(trimmed)) {
    tenths = Number(trimmed);
  } else {
    return err('invalid');
  }
  return isInRange(tenths) ? ok(tenths) : err('outOfRange');
}

/** 385 → "38.5"、380 → "38.0" */
export function formatTemperature(tenths: number): string {
  return (tenths / 10).toFixed(1);
}
