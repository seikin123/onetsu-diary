export type ChildId = string;
export type EntryId = string;

export const SYMPTOM_TAGS = ['cough', 'runnyNose', 'soreThroat', 'vomiting', 'diarrhea', 'stomachache', 'fatigue'] as const;
export type SymptomTag = (typeof SYMPTOM_TAGS)[number];

export type AntipyreticRoute = 'oral' | 'suppository';

export interface Child {
  id: ChildId;
  /** 呼び名。空文字のときは画面に「こども n」と出す（n は並び順、1 始まり） */
  name: string;
  /** ISO 8601（UTC）。Date#toISOString の形 */
  createdAt: string;
}

export interface Entry {
  id: EntryId;
  childId: ChildId;
  /** できごとの時刻。ISO 8601（UTC）。Date#toISOString の形 */
  at: string;
  /** 体温を 10 倍した整数（38.5℃ は 385）。無いときは null */
  tempTenths: number | null;
  antipyretic: AntipyreticRoute | null;
  /** 重複なし。SYMPTOM_TAGS の並び順 */
  symptoms: SymptomTag[];
  /** 前後の空白を除いた 0〜40 文字。改行なし */
  memo: string;
}

export interface AppData {
  schemaVersion: 1;
  children: Child[];
  entries: Entry[];
}

/** 連続した暦日の区間。startMs は最初の日のローカル 0 時、endMs は最後の日の翌日のローカル 0 時（endMs は含まない） */
export interface Period {
  startMs: number;
  endMs: number;
  /** 日数。1〜7 */
  days: number;
}
