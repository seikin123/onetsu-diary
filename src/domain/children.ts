import { newId as defaultNewId } from './id';
import { CHILD_NAME_MAX, MAX_CHILDREN, SCHEMA_VERSION } from './limits';
import { childFallbackName } from './messages';
import { err, ok, type Result } from './result';
import { replaceControlChars } from './text';
import type { AppData, Child, ChildId } from './types';

/**
 * 名前を保存する形に整える。制御文字（改行、タブを含む）を 1 つずつ半角スペースにし、前後の空白を除く。
 * 整えた後で 10 文字（コードポイント）を超えたら null
 */
function normalizeName(name: string): string | null {
  const trimmed = replaceControlChars(name).trim();
  return Array.from(trimmed).length > CHILD_NAME_MAX ? null : trimmed;
}

/** 最初のデータ。名前が空の子ども 1 人、記録 0 件 */
export function createInitialData(now: Date, newId: () => string = defaultNewId): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    children: [{ id: newId(), name: '', createdAt: now.toISOString() }],
    entries: [],
  };
}

/**
 * 子どもを最後に足す。名前は前後の空白を除く（空文字は許す）。
 * 確かめの順は「limitReached（もう 3 人いる）→ nameTooLong（10 文字を超える）」。
 */
export function addChild(data: AppData, name: string, now: Date, newId: () => string = defaultNewId): Result<AppData, 'limitReached' | 'nameTooLong'> {
  if (data.children.length >= MAX_CHILDREN) {
    return err('limitReached');
  }
  const normalized = normalizeName(name);
  if (normalized === null) {
    return err('nameTooLong');
  }
  const child: Child = { id: newId(), name: normalized, createdAt: now.toISOString() };
  return ok({ ...data, children: [...data.children, child] });
}

/**
 * 子どもの名前を変える。名前は前後の空白を除く（空文字は許す）。
 * 確かめの順は「notFound（その id の子がいない）→ nameTooLong（10 文字を超える）」。
 */
export function renameChild(data: AppData, id: ChildId, name: string): Result<AppData, 'nameTooLong' | 'notFound'> {
  if (!data.children.some((c) => c.id === id)) {
    return err('notFound');
  }
  const normalized = normalizeName(name);
  if (normalized === null) {
    return err('nameTooLong');
  }
  return ok({ ...data, children: data.children.map((c) => (c.id === id ? { ...c, name: normalized } : c)) });
}

/** その子と、その子の記録を除く。0 人になったら、名前が空の子どもを 1 人作って返す */
export function removeChild(data: AppData, id: ChildId, now: Date, newId: () => string = defaultNewId): AppData {
  const children = data.children.filter((c) => c.id !== id);
  const entries = data.entries.filter((e) => e.childId !== id);
  if (children.length === 0) {
    return { ...data, children: createInitialData(now, newId).children, entries };
  }
  return { ...data, children, entries };
}

/** 名前が空なら「こども {n}」（n は children の中の並び順、1 始まり）。id が無ければ '' */
export function childDisplayName(children: Child[], id: ChildId): string {
  const index = children.findIndex((c) => c.id === id);
  if (index === -1) {
    return '';
  }
  const { name } = children[index];
  return name === '' ? childFallbackName(index + 1) : name;
}
