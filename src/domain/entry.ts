import { newId as defaultNewId } from './id';
import { MEMO_MAX, TEMP_MAX_TENTHS, TEMP_MIN_TENTHS } from './limits';
import { err, ok, type Result } from './result';
import { replaceControlChars } from './text';
import { SYMPTOM_TAGS, type AntipyreticRoute, type AppData, type ChildId, type Entry, type EntryId, type SymptomTag } from './types';

export interface EntryDraft { childId: ChildId; at: Date; tempTenths: number | null; antipyretic: AntipyreticRoute | null; symptoms: SymptomTag[]; memo: string }
export type EntryError = 'empty' | 'futureTime' | 'memoTooLong' | 'tempOutOfRange';

/** 記録の中身のうち、下書きから整えて作る部分（id を除いたもの） */
type EntryContent = Omit<Entry, 'id'>;

/**
 * メモを保存する形に整える。CRLF を 1 つの改行として数えた後、
 * 制御文字（改行、タブを含む）を 1 つずつ半角スペースにし、前後の空白を除く
 */
function normalizeMemo(memo: string): string {
  return replaceControlChars(memo.replace(/\r\n/g, '\n')).trim();
}

/** 症状を保存する形に整える。重複を除き、SYMPTOM_TAGS の並び順にする */
function normalizeSymptoms(symptoms: SymptomTag[]): SymptomTag[] {
  return SYMPTOM_TAGS.filter((tag) => symptoms.includes(tag));
}

/**
 * 下書きを確かめ、保存する形に整える。
 * 誤りは見つけた全部を「empty → futureTime → memoTooLong → tempOutOfRange」の順で返す。
 */
function validateDraft(draft: EntryDraft, now: Date): Result<EntryContent, EntryError[]> {
  const memo = normalizeMemo(draft.memo);
  const symptoms = normalizeSymptoms(draft.symptoms);
  const { tempTenths, antipyretic } = draft;

  const errors: EntryError[] = [];
  if (tempTenths === null && antipyretic === null && symptoms.length === 0 && memo === '') {
    errors.push('empty');
  }
  if (draft.at.getTime() > now.getTime()) {
    errors.push('futureTime');
  }
  if (Array.from(memo).length > MEMO_MAX) {
    errors.push('memoTooLong');
  }
  if (tempTenths !== null && (!Number.isInteger(tempTenths) || tempTenths < TEMP_MIN_TENTHS || tempTenths > TEMP_MAX_TENTHS)) {
    errors.push('tempOutOfRange');
  }
  if (errors.length > 0) {
    return err(errors);
  }
  return ok({ childId: draft.childId, at: draft.at.toISOString(), tempTenths, antipyretic, symptoms, memo });
}

/** 下書きを確かめて記録を作る。newId の既定は domain/id の newId */
export function createEntry(draft: EntryDraft, now: Date, newId: () => string = defaultNewId): Result<Entry, EntryError[]> {
  const content = validateDraft(draft, now);
  return content.ok ? ok({ id: newId(), ...content.value }) : content;
}

/** id を保ったまま中身を置き換える。確かめる内容は createEntry と同じ */
export function updateEntry(original: Entry, draft: EntryDraft, now: Date): Result<Entry, EntryError[]> {
  const content = validateDraft(draft, now);
  return content.ok ? ok({ id: original.id, ...content.value }) : content;
}

/** 記録を 1 件、最後に足す */
export function addEntry(data: AppData, entry: Entry): AppData {
  return { ...data, entries: [...data.entries, entry] };
}

/** 同じ id の記録を置き換える。無ければ何も変えない */
export function replaceEntry(data: AppData, entry: Entry): AppData {
  if (!data.entries.some((e) => e.id === entry.id)) {
    return data;
  }
  return { ...data, entries: data.entries.map((e) => (e.id === entry.id ? entry : e)) };
}

/** その id の記録を除く */
export function removeEntry(data: AppData, id: EntryId): AppData {
  return { ...data, entries: data.entries.filter((e) => e.id !== id) };
}

/** 記録を、時刻の昇順（同時刻は元の並び順）に並べた新しい配列を返す */
export function sortEntriesByTime(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** その子の記録を、時刻の昇順（同時刻は元の並び順）で返す */
export function entriesOfChild(data: AppData, childId: ChildId): Entry[] {
  return sortEntriesByTime(data.entries.filter((e) => e.childId === childId));
}
