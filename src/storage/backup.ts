import { childDisplayName } from '../domain/children';
import { formatFileDate } from '../domain/datetime';
import { BACKUP_APP_ID, MAX_CHILDREN, SCHEMA_VERSION } from '../domain/limits';
import { err, type Result } from '../domain/result';
import type { AppData, Child, ChildId, Entry } from '../domain/types';
import { parseAppData } from './schema';

export interface BackupFile {
  app: 'netsu-kiroku';
  schemaVersion: 1;
  exportedAt: string;
  data: AppData;
}

export type BackupError = 'notJson' | 'wrongShape' | 'newerVersion';

export interface SameNameCandidate {
  incomingChildId: ChildId;
  currentChildId: ChildId;
  displayName: string;
}

/** 「同じ子」とする対応。キーは読み込む側の子の id、値はいまの子の id */
export type MergeDecision = Record<ChildId, ChildId>;

export type MergeResult =
  | { ok: true; data: AppData; added: number; skipped: number }
  | { ok: false; error: 'tooManyChildren' };

/** 書き出すファイルの中身を作る。JSON.stringify(BackupFile, null, 2) */
export function serializeBackup(data: AppData, now: Date): string {
  const file: BackupFile = {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data,
  };
  return JSON.stringify(file, null, 2);
}

/** 書き出すファイルの名前。"netsu-kiroku-2026-12-24.json"（ローカルの日付、月日は 2 桁） */
export function backupFileName(now: Date): string {
  return `${BACKUP_APP_ID}-${formatFileDate(now)}.json`;
}

/**
 * 書き出したファイルの中身を読む。確かめる順は次のとおり。
 * JSON として読める（notJson）→ 配列でないオブジェクト → app が合う → 外側の schemaVersion
 * （数でない・整数でない・1 未満は wrongShape、1 より大きければ newerVersion）→ data がある → parseAppData(data)
 */
export function parseBackup(text: string): Result<AppData, BackupError> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return err('notJson');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return err('wrongShape');
  if (!('app' in value) || value.app !== BACKUP_APP_ID) return err('wrongShape');

  const version = 'schemaVersion' in value ? value.schemaVersion : undefined;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return err('wrongShape');
  if (version > SCHEMA_VERSION) return err('newerVersion');

  if (!('data' in value)) return err('wrongShape');
  return parseAppData(value.data);
}

/** まっさらな子（名前が空で、そのデータの中に記録が 0 件の子）の id を集める */
function blankChildIds(data: AppData): Set<ChildId> {
  const idsWithEntries = new Set(data.entries.map((entry) => entry.childId));
  const blankIds = new Set<ChildId>();
  for (const child of data.children) {
    if (child.name === '' && !idsWithEntries.has(child.id)) blankIds.add(child.id);
  }
  return blankIds;
}

/** まっさらな子を取り除いた子どもの並びを返す（読み込みでは、いまの側をこの並びで考える） */
function childrenWithoutBlank(data: AppData): Child[] {
  const blankIds = blankChildIds(data);
  return data.children.filter((child) => !blankIds.has(child.id));
}

/**
 * 「同じ子ですか」と聞く候補を返す。
 * 読み込む側の子のうち、まっさらでなく、id がいまの側に無く、画面に出る名前がいまのどれかの子と同じもの。
 * いまの側は、まっさらな子を取り除いた並びで名前を数える。対応先が複数あれば並びが先の子。
 */
export function findSameNameCandidates(current: AppData, incoming: AppData): SameNameCandidate[] {
  const currentChildren = childrenWithoutBlank(current);
  const currentIds = new Set(currentChildren.map((child) => child.id));
  const incomingBlankIds = blankChildIds(incoming);

  const candidates: SameNameCandidate[] = [];
  for (const child of incoming.children) {
    if (incomingBlankIds.has(child.id) || currentIds.has(child.id)) continue;
    const displayName = childDisplayName(incoming.children, child.id);
    const sameName = currentChildren.find((c) => childDisplayName(currentChildren, c.id) === displayName);
    if (sameName !== undefined) {
      candidates.push({ incomingChildId: child.id, currentChildId: sameName.id, displayName });
    }
  }
  return candidates;
}

/**
 * いまの記録に、読み込んだ記録を足す。引数は書き換えない。
 *
 * - いまの側のまっさらな子は取り除いて考える。読み込む側のまっさらな子は足さない。
 * - 子どもの対応: id がいまの側にあれば同じ子（名前はいまの側を保つ）。sameChild に載っていて、
 *   対応先がいまの側にあれば、その子と同じ子。どちらでもなければ新しい子として後ろに足す。
 * - ただし、新しい子のうち、ファイルの中に記録が 1 件以上あって、その全部がもういまの側にある子は足さない
 *   （同じファイルをもう一度読んだときに、記録 0 件の子だけが増えるのを防ぐ）。記録が 0 件の、名前のある子は足す。
 * - 足した後の子どもが 3 人を超えたら 'tooManyChildren'（上の決まりで除いた後の人数で見る）。
 * - 記録: id がいまの側にあれば飛ばす（skipped）。無ければ、childId を対応先に書き換えて足す（added）。
 * - 足すものが 1 つも無い（新しい子が 0 人で、added が 0）ときは、current をそのまま返す（まっさらな子も残す）。
 */
export function mergeData(current: AppData, incoming: AppData, sameChild: MergeDecision = {}): MergeResult {
  const currentChildren = childrenWithoutBlank(current);
  const currentIds = new Set(currentChildren.map((child) => child.id));
  const currentEntryIds = new Set(current.entries.map((entry) => entry.id));
  const incomingBlankIds = blankChildIds(incoming);

  /** その子の記録がファイルの中に 1 件以上あり、その全部がもういまの側にあるか */
  const hasOnlyKnownEntries = (childId: ChildId): boolean => {
    const entries = incoming.entries.filter((entry) => entry.childId === childId);
    return entries.length > 0 && entries.every((entry) => currentEntryIds.has(entry.id));
  };

  // 読み込む側の子の id → 足した後の子の id
  const targetIdOf = new Map<ChildId, ChildId>();
  const newChildren: Child[] = [];
  for (const child of incoming.children) {
    if (incomingBlankIds.has(child.id)) continue;
    if (currentIds.has(child.id)) {
      targetIdOf.set(child.id, child.id);
      continue;
    }
    const decided = Object.prototype.hasOwnProperty.call(sameChild, child.id) ? sameChild[child.id] : undefined;
    if (decided !== undefined && currentIds.has(decided)) {
      targetIdOf.set(child.id, decided);
      continue;
    }
    // 足せる記録が 1 件も無い子は足さない。その子の記録は、下で「もうある記録」として飛ばされる
    if (hasOnlyKnownEntries(child.id)) continue;
    targetIdOf.set(child.id, child.id);
    newChildren.push({ id: child.id, name: child.name, createdAt: child.createdAt });
  }

  const children = [...currentChildren, ...newChildren];
  if (children.length > MAX_CHILDREN) return { ok: false, error: 'tooManyChildren' };

  const addedEntries: Entry[] = [];
  let skipped = 0;
  for (const entry of incoming.entries) {
    const targetId = targetIdOf.get(entry.childId);
    // 対応先が無い記録は parseAppData を通ったデータには無い。子どものいない記録を作らないよう、足さない
    if (currentEntryIds.has(entry.id) || targetId === undefined) {
      skipped += 1;
      continue;
    }
    addedEntries.push({
      id: entry.id,
      childId: targetId,
      at: entry.at,
      tempTenths: entry.tempTenths,
      antipyretic: entry.antipyretic,
      symptoms: [...entry.symptoms],
      memo: entry.memo,
    });
  }

  if (newChildren.length === 0 && addedEntries.length === 0) {
    return { ok: true, data: current, added: 0, skipped };
  }

  return {
    ok: true,
    data: { schemaVersion: SCHEMA_VERSION, children, entries: [...current.entries, ...addedEntries] },
    added: addedEntries.length,
    skipped,
  };
}
