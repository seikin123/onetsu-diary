import type { AppData, Child, Entry } from '../../domain/types';

/** UUID v4 の形（版の桁が 4、バリアントの桁が 8・9・a・b） */
export const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * 決まった値を順に返す newId の作り物。
 * 例: sequentialIds('c') は "c-1"、"c-2"… を返す。
 */
export function sequentialIds(prefix = 'id'): () => string {
  let count = 0;
  return () => {
    count += 1;
    return `${prefix}-${count}`;
  };
}

/**
 * ローカル時刻から、保存する形（ISO 8601・UTC）の文字列を作る。
 * monthIndex は Date と同じ 0 始まり（12 月は 11）。
 */
export function isoAt(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0,
): string {
  return new Date(year, monthIndex, day, hour, minute, second, ms).toISOString();
}

/** ローカルの、その日の 0 時のミリ秒 */
export function dayMs(year: number, monthIndex: number, day: number): number {
  return new Date(year, monthIndex, day).getTime();
}

/** 子どもの作り物。既定は id "c1"、名前「たろう」 */
export function makeChild(overrides: Partial<Child> = {}): Child {
  return { id: 'c1', name: 'たろう', createdAt: '2026-12-20T00:00:00.000Z', ...overrides };
}

/** 記録の作り物。既定は id "e1"、子ども "c1"、2026-12-24 14:32（日本時間）、38.5℃ */
export function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'e1',
    childId: 'c1',
    at: '2026-12-24T05:32:00.000Z',
    tempTenths: 385,
    antipyretic: null,
    symptoms: [],
    memo: '',
    ...overrides,
  };
}

/** AppData の作り物 */
export function makeData(children: Child[], entries: Entry[] = []): AppData {
  return { schemaVersion: 1, children, entries };
}

/** JSON にできる値の、深い写し */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * 中まで凍らせる。凍らせた値を書き換えようとすると TypeError になるので、
 * 「引数を書き換えない」を確かめるときに使う。
 */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) {
      deepFreeze(inner);
    }
  }
  return value;
}

/** id の順に並べた写し（並びを決めていない配列を比べるときに使う） */
export function sortById<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
