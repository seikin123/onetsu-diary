import { BROKEN_KEY_PREFIX, ONBOARDED_KEY, STORAGE_KEY } from '../domain/limits';
import { err, ok, type Result } from '../domain/result';
import type { AppData } from '../domain/types';
import { parseAppData } from './schema';

export type LoadResult =
  | { kind: 'ok'; data: AppData }
  | { kind: 'empty' }
  | { kind: 'broken'; raw: string }
  | { kind: 'unavailable' };

type WriteError = 'quotaExceeded' | 'unavailable';

/**
 * 使う保存先を決める。引数が無ければ window.localStorage。
 * 端末の設定によっては window.localStorage に触れただけで例外が出るので、必ず try の中で呼ぶ。
 */
function resolveStorage(storage: Storage | undefined): Storage {
  return storage ?? window.localStorage;
}

/** 書き込みで出た例外を、空きが足りないのか、保存先に触れないのかに分ける */
function toWriteError(error: unknown): WriteError {
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : undefined;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' ? 'quotaExceeded' : 'unavailable';
}

/**
 * 保存してある記録を読む。
 * キーが無ければ 'empty'。JSON でない／形が違う／新しい版は 'broken'（raw は保存されていた文字列）。
 * 保存先に触れない（例外）なら 'unavailable'。
 */
export function load(storage?: Storage): LoadResult {
  let raw: string | null;
  try {
    raw = resolveStorage(storage).getItem(STORAGE_KEY);
  } catch {
    return { kind: 'unavailable' };
  }
  if (typeof raw !== 'string') return { kind: 'empty' };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { kind: 'broken', raw };
  }
  const parsed = parseAppData(value);
  return parsed.ok ? { kind: 'ok', data: parsed.value } : { kind: 'broken', raw };
}

/** 記録を丸ごと保存する。保存する文字列は JSON.stringify(data)（包まない） */
export function save(data: AppData, storage?: Storage): Result<void, WriteError> {
  try {
    resolveStorage(storage).setItem(STORAGE_KEY, JSON.stringify(data));
    return ok(undefined);
  } catch (error) {
    return err(toWriteError(error));
  }
}

/**
 * 壊れた中身を `BROKEN_KEY_PREFIX + now.toISOString()` のキーへ写してから、STORAGE_KEY を消す。
 * 写せなかったら STORAGE_KEY は消さない。
 */
export function quarantineBroken(raw: string, now: Date, storage?: Storage): Result<void, WriteError> {
  try {
    const target = resolveStorage(storage);
    target.setItem(BROKEN_KEY_PREFIX + now.toISOString(), raw);
    target.removeItem(STORAGE_KEY);
    return ok(undefined);
  } catch (error) {
    return err(toWriteError(error));
  }
}

/** はじめての案内を済ませたか。ONBOARDED_KEY があれば true（値は見ない）。保存先に触れなければ false */
export function isOnboarded(storage?: Storage): boolean {
  try {
    return resolveStorage(storage).getItem(ONBOARDED_KEY) !== null;
  } catch {
    return false;
  }
}

/** はじめての案内を済ませた印を付ける。保存先に触れなくても例外を出さない */
export function setOnboarded(storage?: Storage): void {
  try {
    resolveStorage(storage).setItem(ONBOARDED_KEY, '1');
  } catch {
    // 印を付けられなくても、次に開いたときに案内がもう一度出るだけなので、何もしない
  }
}
