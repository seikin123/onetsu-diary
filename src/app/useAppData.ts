import { useEffect, useRef, useState } from 'react';
import { addChild, createInitialData, removeChild, renameChild } from '../domain/children';
import { formatFileDate } from '../domain/datetime';
import { addEntry, createEntry, removeEntry, replaceEntry, updateEntry, type EntryDraft, type EntryError } from '../domain/entry';
import { STORAGE_KEY } from '../domain/limits';
import {
  E1_TEMP_RANGE,
  E2_FUTURE_TIME,
  E4_CHILD_LIMIT,
  E6_SAVE_FAILED,
  E7_BAD_FILE,
  E8_NEWER_FILE,
  E9_TOO_MANY_CHILDREN,
  EC_CHANGED_ELSEWHERE,
  i2Imported,
} from '../domain/messages';
import { err, ok, type Result } from '../domain/result';
import type { AppData, ChildId, Entry, EntryId } from '../domain/types';
import { downloadTextFile } from '../platform/files';
import {
  backupFileName,
  findSameNameCandidates,
  mergeData,
  parseBackup,
  serializeBackup,
  type MergeDecision,
  type SameNameCandidate,
} from '../storage/backup';
import { isOnboarded, load, quarantineBroken, save, setOnboarded } from '../storage/repository';

/** 読み込むファイルの中身と、「同じ子か」を聞く候補 */
export interface ImportPlan {
  incoming: AppData;
  candidates: SameNameCandidate[];
}

/**
 * 記録を読めて、使える状態。
 * 操作は「土台を保存先から読み直す → 新しい AppData を作る → 保存 → 成功したら state を入れ替える」の順で行う。
 * 失敗は例外でなく、画面に出す文（E1 など）で返す。
 * 操作の相手（子ども・記録）が、ほかの窓で消えていたときは、保存せずに読み直して EC_CHANGED_ELSEWHERE を返す。
 * 保存先の中身が、開いた後で読めないものに変わっていたときは、その中身を別のキーへ写してから保存する（中身を捨てない）。
 */
export interface ReadyApp {
  status: 'ready';
  data: AppData;
  /** 選んでいる子ども。消されたら先頭の子に戻る */
  selectedChildId: ChildId;
  /** 保存先が使えず、メモリの中だけで動いている（E6 を出したままにする） */
  memoryOnly: boolean;
  /** 「使い始める」を押したことがある */
  onboarded: boolean;
  finishOnboarding(): void;
  selectChild(id: ChildId): void;
  /** 下書きから記録を作って足す */
  recordEntry(draft: EntryDraft): Result<Entry, string>;
  /** id を保ったまま、記録の中身を置き換える */
  reviseEntry(original: Entry, draft: EntryDraft): Result<Entry, string>;
  /** 記録を消す。失敗したら画面に出す文、成功なら null */
  deleteEntry(id: EntryId): string | null;
  /** 名前が空の子どもを足し、その子を選ぶ。失敗したら画面に出す文、成功なら null */
  appendChild(): string | null;
  changeChildName(id: ChildId, name: string): string | null;
  /** その子と、その子の記録を消す */
  deleteChild(id: ChildId): string | null;
  /** すべての子どもと記録を、1 つのファイルに書き出す */
  exportBackup(): void;
  /** 書き出したファイルの文字列を確かめ、読み込む中身と候補を返す。まだ何も変えない */
  readBackup(text: string): Result<ImportPlan, string>;
  /** 読み込む中身をいまの記録に足す。成功は画面に出す文（I2） */
  importBackup(incoming: AppData, decision: MergeDecision): Result<string, string>;
}

/** 保存してある記録を読めなかった状態。壊れた記録の窓だけを出す */
export interface BrokenApp {
  status: 'broken';
  /** 壊れた中身を、そのままファイルに書き出す */
  exportBroken(): void;
  /** 壊れた中身を別のキーへ移し、新しいデータで始める。移せなかったら画面に出す文、成功なら null */
  startFresh(): string | null;
}

export type AppDataApi = ReadyApp | BrokenApp;

type Stored = { status: 'ready'; data: AppData; memoryOnly: boolean } | { status: 'broken'; raw: string };

/** 操作の土台 */
interface Base {
  data: AppData;
  /** 保存先にあった、読めない中身（壊れた中身、新しい版の中身）。無ければ null。上書きする前に、別のキーへ写す */
  brokenRaw: string | null;
}

/** 土台に操作を当てた結果 */
type Applied<T> =
  /** 保存する中身と、呼んだ所へ返す値 */
  | { kind: 'save'; next: AppData; value: T }
  /** 操作の相手（子ども・記録）が土台に居ない */
  | { kind: 'missing' }
  /** 決まりに合わないので行わない。message は画面に出す文 */
  | { kind: 'refused'; message: string };

function hasChild(data: AppData, id: ChildId): boolean {
  return data.children.some((child) => child.id === id);
}

function hasEntry(data: AppData, id: EntryId): boolean {
  return data.entries.some((entry) => entry.id === id);
}

/** 操作の結果を「失敗したら画面に出す文、成功なら null」の形にする */
function failureOf(result: Result<unknown, string>): string | null {
  return result.ok ? null : result.error;
}

/** 起動のときに 1 回、保存してある記録を読む。無ければ最初のデータを作って保存する */
function startUp(): Stored {
  const loaded = load();
  switch (loaded.kind) {
    case 'ok':
      return { status: 'ready', data: loaded.data, memoryOnly: false };
    case 'broken':
      return { status: 'broken', raw: loaded.raw };
    case 'unavailable':
      return { status: 'ready', data: createInitialData(new Date()), memoryOnly: true };
    case 'empty': {
      const data = createInitialData(new Date());
      // 保存の成否にかかわらず使い始める。保存できない端末では、次の操作で E6 が出る
      save(data);
      return { status: 'ready', data, memoryOnly: false };
    }
  }
}

/** 記録の誤りを、画面に出す文にする。empty と memoTooLong は画面の側で防いでいるので、ここへは来ない */
function messageForEntryErrors(errors: EntryError[]): string {
  if (errors.includes('futureTime')) {
    return E2_FUTURE_TIME;
  }
  if (errors.includes('tempOutOfRange')) {
    return E1_TEMP_RANGE;
  }
  return E6_SAVE_FAILED;
}

/** 記録の読み込み・保存と、記録や子どもへの操作をまとめる */
export function useAppData(): AppDataApi {
  const [stored, setStored] = useState<Stored>(startUp);
  const [selectedId, setSelectedId] = useState<ChildId | null>(null);
  const [onboarded, setOnboardedFlag] = useState<boolean>(() => isOnboarded());
  // この窓が持つ、いちばん新しい AppData（壊れた記録の窓を出している間は null）。
  // 古い描画の関数から呼ばれたときや、保存先を読めないときの土台にする
  const latestRef = useRef<AppData | null>(stored.status === 'ready' ? stored.data : null);
  const isMemoryOnly = stored.status === 'ready' && stored.memoryOnly;

  /** state を入れ替える（保存はしない） */
  const adopt = (next: AppData, memoryOnly: boolean) => {
    latestRef.current = next;
    setStored({ status: 'ready', data: next, memoryOnly });
  };

  /** 保存してから state を入れ替える。保存先が最初から使えないときは、メモリの中だけで入れ替える */
  const commit = (next: AppData, memoryOnly: boolean): boolean => {
    if (!save(next).ok && !memoryOnly) {
      return false;
    }
    adopt(next, memoryOnly);
    return true;
  };

  // 画面に戻ったとき、ほかの窓が保存したときに、保存先を読み直す（古い記録を出したままにしない）
  useEffect(() => {
    if (isMemoryOnly) {
      // メモリの中だけで動いているときは、読み直さない
      return undefined;
    }
    /** 保存先を読めて、中身がこの窓の記録と違っていたら、state を入れ替える。読めないときは何もしない */
    const refresh = () => {
      const loaded = load();
      if (loaded.kind !== 'ok') {
        return;
      }
      const current = latestRef.current;
      if (current !== null && JSON.stringify(current) === JSON.stringify(loaded.data)) {
        return;
      }
      latestRef.current = loaded.data;
      setStored({ status: 'ready', data: loaded.data, memoryOnly: false });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    };
    const handleStorage = (event: StorageEvent) => {
      // key が null なのは、保存先が丸ごと消されたとき
      if (event.key === STORAGE_KEY || event.key === null) {
        refresh();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isMemoryOnly]);

  if (stored.status === 'broken') {
    const { raw } = stored;
    /**
     * ボタンを押したときに、保存先を読み直して、扱う中身を決める。
     * 読めない中身があれば、いま保存先にあるほうを返す（起動の後で、別の読めない中身に変わっていることがある）。
     * 保存先が空か、触れないときは、起動のときに読んだ中身を返す。
     * 読める記録になっていたら（ほかの窓が先に新しく始めた）、その記録で通常の画面に替えて、null を返す。
     */
    const readBrokenRaw = (): string | null => {
      const loaded = load();
      if (loaded.kind === 'ok') {
        adopt(loaded.data, false);
        return null;
      }
      return loaded.kind === 'broken' ? loaded.raw : raw;
    };
    return {
      status: 'broken',
      exportBroken: () => {
        const current = readBrokenRaw();
        if (current !== null) {
          downloadTextFile(`netsu-kiroku-broken-${formatFileDate(new Date())}.txt`, current);
        }
      },
      startFresh: () => {
        const current = readBrokenRaw();
        if (current === null) {
          return null;
        }
        const now = new Date();
        if (!quarantineBroken(current, now).ok) {
          return E6_SAVE_FAILED;
        }
        const data = createInitialData(now);
        save(data);
        adopt(data, false);
        return null;
      },
    };
  }

  const { data, memoryOnly } = stored;
  const selectedChildId = (data.children.find((c) => c.id === selectedId) ?? data.children[0]).id;

  /**
   * 操作の土台。ほかの窓が足した記録を消さないよう、操作のたびに保存先から読み直す。
   * メモリの中だけで動いているときと、保存先を読めないときは、この窓が持っている記録を使う。
   * 保存先に読めない中身があったときは、それも返す（上書きする前に、別のキーへ写すため）。
   */
  const readBase = (): Base => {
    const own = latestRef.current ?? data;
    if (memoryOnly) {
      return { data: own, brokenRaw: null };
    }
    const loaded = load();
    if (loaded.kind === 'ok') {
      return { data: loaded.data, brokenRaw: null };
    }
    return { data: own, brokenRaw: loaded.kind === 'broken' ? loaded.raw : null };
  };

  /**
   * 操作を 1 つ行う。土台を読み直し、操作を当てて保存し、成功したら state を入れ替える。
   * 保存しないとき（相手が土台に居ない、決まりに合わない）は、state を土台に入れ替えて、画面に出す文を返す。
   */
  const run = <T>(apply: (base: AppData) => Applied<T>): Result<T, string> => {
    const base = readBase();
    const applied = apply(base.data);
    if (applied.kind !== 'save') {
      adopt(base.data, memoryOnly);
      return err(applied.kind === 'missing' ? EC_CHANGED_ELSEWHERE : applied.message);
    }
    // 保存先の中身が読めないものに変わっていたら、上書きする前に別のキーへ写す。写せなければ、保存しない
    if (base.brokenRaw !== null && !quarantineBroken(base.brokenRaw, new Date()).ok) {
      return err(E6_SAVE_FAILED);
    }
    return commit(applied.next, memoryOnly) ? ok(applied.value) : err(E6_SAVE_FAILED);
  };

  return {
    status: 'ready',
    data,
    selectedChildId,
    memoryOnly,
    onboarded,
    finishOnboarding: () => {
      setOnboarded();
      setOnboardedFlag(true);
    },
    selectChild: setSelectedId,
    recordEntry: (draft) => {
      const created = createEntry(draft, new Date());
      if (!created.ok) {
        return err(messageForEntryErrors(created.error));
      }
      const entry = created.value;
      return run<Entry>((base) => (hasChild(base, entry.childId) ? { kind: 'save', next: addEntry(base, entry), value: entry } : { kind: 'missing' }));
    },
    reviseEntry: (original, draft) => {
      const revised = updateEntry(original, draft, new Date());
      if (!revised.ok) {
        return err(messageForEntryErrors(revised.error));
      }
      const entry = revised.value;
      return run<Entry>((base) =>
        hasEntry(base, entry.id) && hasChild(base, entry.childId)
          ? { kind: 'save', next: replaceEntry(base, entry), value: entry }
          : { kind: 'missing' },
      );
    },
    deleteEntry: (id) =>
      failureOf(run<null>((base) => (hasEntry(base, id) ? { kind: 'save', next: removeEntry(base, id), value: null } : { kind: 'missing' }))),
    appendChild: () => {
      const result = run<ChildId>((base) => {
        const added = addChild(base, '', new Date());
        if (!added.ok) {
          return { kind: 'refused', message: added.error === 'limitReached' ? E4_CHILD_LIMIT : E6_SAVE_FAILED };
        }
        const { children } = added.value;
        return { kind: 'save', next: added.value, value: children[children.length - 1].id };
      });
      if (!result.ok) {
        return result.error;
      }
      setSelectedId(result.value);
      return null;
    },
    changeChildName: (id, name) =>
      failureOf(
        run<null>((base) => {
          const renamed = renameChild(base, id, name);
          if (renamed.ok) {
            return { kind: 'save', next: renamed.value, value: null };
          }
          return renamed.error === 'notFound' ? { kind: 'missing' } : { kind: 'refused', message: E6_SAVE_FAILED };
        }),
      ),
    deleteChild: (id) =>
      failureOf(
        run<null>((base) => (hasChild(base, id) ? { kind: 'save', next: removeChild(base, id, new Date()), value: null } : { kind: 'missing' })),
      ),
    exportBackup: () => {
      const now = new Date();
      downloadTextFile(backupFileName(now), serializeBackup(readBase().data, now));
    },
    readBackup: (text) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        return err(parsed.error === 'newerVersion' ? E8_NEWER_FILE : E7_BAD_FILE);
      }
      return ok({ incoming: parsed.value, candidates: findSameNameCandidates(readBase().data, parsed.value) });
    },
    importBackup: (incoming, decision) =>
      run<string>((base) => {
        const merged = mergeData(base, incoming, decision);
        return merged.ok
          ? { kind: 'save', next: merged.data, value: i2Imported(merged.added, merged.skipped) }
          : { kind: 'refused', message: E9_TOO_MANY_CHILDREN };
      }),
  };
}
