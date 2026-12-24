import { CHILD_NAME_MAX, MEMO_MAX, SCHEMA_VERSION, TEMP_MAX_TENTHS, TEMP_MIN_TENTHS } from '../domain/limits';
import { err, ok, type Result } from '../domain/result';
import {
  SYMPTOM_TAGS,
  type AntipyreticRoute,
  type AppData,
  type Child,
  type ChildId,
  type Entry,
  type EntryId,
  type SymptomTag,
} from '../domain/types';

/** 配列でないオブジェクトかを確かめる */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 配列ならそのまま（要素は unknown として）返す。配列でなければ null */
function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

/** 文字数をコードポイントで数える */
function countChars(text: string): number {
  return Array.from(text).length;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

/**
 * Date#toISOString の形の文字列かを確かめる（Date として読めて、読み直した値が元と同じ）。
 * ブラウザごとに読み方が違う形（"2026"、"12/24/2026 10:00" など）は通さない。
 */
function isIsoDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

/**
 * 制御文字（U+0000〜U+001F、U+007F）が 1 つでもあるかを確かめる。
 * 改行やタブも含む。1 枚を画像にするとき、XML として読めなくなる文字を入れないため。
 */
function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** null か、350〜420 の整数かを確かめる */
function isTempTenths(value: unknown): value is number | null {
  if (value === null) return true;
  return typeof value === 'number' && Number.isInteger(value) && value >= TEMP_MIN_TENTHS && value <= TEMP_MAX_TENTHS;
}

function isAntipyretic(value: unknown): value is AntipyreticRoute | null {
  return value === null || value === 'oral' || value === 'suppository';
}

function isSymptomTag(value: unknown): value is SymptomTag {
  const tags: readonly string[] = SYMPTOM_TAGS;
  return typeof value === 'string' && tags.includes(value);
}

/** 症状の配列を読む。知らない値や重複があれば null。並びは変えない */
function parseSymptoms(value: unknown): SymptomTag[] | null {
  const list = asArray(value);
  if (list === null) return null;
  const symptoms: SymptomTag[] = [];
  for (const item of list) {
    if (!isSymptomTag(item) || symptoms.includes(item)) return null;
    symptoms.push(item);
  }
  return symptoms;
}

/** 子ども 1 人を読む。形が違えば null。名前は、前後に空白が無く、制御文字（改行を含む）の無いものだけを通す */
function parseChild(value: unknown): Child | null {
  if (!isRecord(value)) return null;
  const { id, name, createdAt } = value;
  if (!isNonEmptyString(id)) return null;
  if (typeof name !== 'string' || countChars(name) > CHILD_NAME_MAX) return null;
  if (name !== name.trim() || hasControlChar(name)) return null;
  if (!isIsoDateString(createdAt)) return null;
  return { id, name, createdAt };
}

/** 記録 1 件を読む。形が違う、子どもが居ない、メモに制御文字がある、中身が何も無いときは null */
function parseEntry(value: unknown, childIds: ReadonlySet<ChildId>): Entry | null {
  if (!isRecord(value)) return null;
  const { id, childId, at, tempTenths, antipyretic, memo } = value;
  if (!isNonEmptyString(id)) return null;
  if (typeof childId !== 'string' || !childIds.has(childId)) return null;
  if (!isIsoDateString(at)) return null;
  if (!isTempTenths(tempTenths)) return null;
  if (!isAntipyretic(antipyretic)) return null;
  const symptoms = parseSymptoms(value.symptoms);
  if (symptoms === null) return null;
  if (typeof memo !== 'string' || countChars(memo) > MEMO_MAX || hasControlChar(memo)) return null;
  const isEmpty = tempTenths === null && antipyretic === null && symptoms.length === 0 && memo.trim() === '';
  if (isEmpty) return null;
  return { id, childId, at, tempTenths, antipyretic, symptoms, memo };
}

/**
 * 素の値が AppData の形かを確かめ、知らないプロパティを落とした AppData を返す。
 * schemaVersion は、数でない・整数でない・1 未満なら 'wrongShape'、1 より大きい整数なら 'newerVersion'
 * （版は children / entries より先に確かめ、新しい版の中身の形は見ない）。
 * それ以外の不一致は、1 つでもあれば全体が 'wrongShape'。甘く直さない。並びは変えない。
 */
export function parseAppData(value: unknown): Result<AppData, 'wrongShape' | 'newerVersion'> {
  if (!isRecord(value)) return err('wrongShape');

  const { schemaVersion } = value;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return err('wrongShape');
  }
  if (schemaVersion > SCHEMA_VERSION) return err('newerVersion');

  const rawChildren = asArray(value.children);
  if (rawChildren === null || rawChildren.length === 0) return err('wrongShape');
  const children: Child[] = [];
  const childIds = new Set<ChildId>();
  for (const rawChild of rawChildren) {
    const child = parseChild(rawChild);
    if (child === null || childIds.has(child.id)) return err('wrongShape');
    childIds.add(child.id);
    children.push(child);
  }

  const rawEntries = asArray(value.entries);
  if (rawEntries === null) return err('wrongShape');
  const entries: Entry[] = [];
  const entryIds = new Set<EntryId>();
  for (const rawEntry of rawEntries) {
    const entry = parseEntry(rawEntry, childIds);
    if (entry === null || entryIds.has(entry.id)) return err('wrongShape');
    entryIds.add(entry.id);
    entries.push(entry);
  }

  return ok({ schemaVersion: SCHEMA_VERSION, children, entries });
}
