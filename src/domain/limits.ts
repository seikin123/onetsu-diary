export const MAX_CHILDREN = 3;
export const CHILD_NAME_MAX = 10;
export const MEMO_MAX = 40;
export const TEMP_MIN_TENTHS = 350;
export const TEMP_MAX_TENTHS = 420;
export const CHART_MIN_C = 35;
export const CHART_MAX_C = 42;
export const SHEET_MAX_DAYS = 7;
/** 1 枚の「解熱剤とメモ」の一覧に使える行数（折り返した後の行。「ほか n 件」の 1 行を含む） */
export const SHEET_LIST_MAX_LINES = 13;
/** 一覧の本文 1 行の幅（全角 1 文字 = 1） */
export const SHEET_LIST_LINE_UNITS = 46;
export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'netsu-kiroku:v1';
export const ONBOARDED_KEY = 'netsu-kiroku:onboarded';
export const BROKEN_KEY_PREFIX = 'netsu-kiroku:broken:';
export const BACKUP_APP_ID = 'netsu-kiroku';
/** 読み込むファイルの大きさの上限（バイト）。超えるものは読まない */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
