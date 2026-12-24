import { buildChartModel, type ChartMargins, type ChartModel, type Size } from '../chart/model';
import { addDays, formatDateTime, formatFullDate } from '../domain/datetime';
import { SHEET_LIST_LINE_UNITS, SHEET_LIST_MAX_LINES } from '../domain/limits';
import { ANTIPYRETIC_LABELS, SHEET_NOTE, SYMPTOM_LABELS } from '../domain/messages';
import { entriesInPeriod } from '../domain/period';
import { formatTemperature } from '../domain/temperature';
import { SYMPTOM_TAGS, type Entry, type EntryId, type Period, type SymptomTag } from '../domain/types';

export interface SheetListRow {
  entryId: EntryId;
  atLabel: string;
  /** 体温、解熱剤、メモをつないだ全文 */
  text: string;
  /** text を SHEET_LIST_LINE_UNITS の幅で折り返したもの。1 行以上 */
  lines: string[];
}

export interface SheetSymptomRow {
  tag: SymptomTag;
  label: string;
  marks: boolean[];
}

export interface SheetModel {
  childName: string;
  /** "2026 年 12 月 22 日(火)〜12 月 24 日(木)" + 全角スペース + "3 日分" */
  periodLabel: string;
  /** "作った日時" + 全角スペース + "12/24(木) 14:40" */
  createdLabel: string;
  period: Period;
  /** formatDayLabel。period.days 個 */
  dayLabels: string[];
  chart: ChartModel;
  /** SYMPTOM_TAGS の順に 7 行固定。marks は日ごと */
  symptomRows: SheetSymptomRow[];
  /** 時刻の昇順。lines の数の合計は、omittedCount が 0 なら SHEET_LIST_MAX_LINES 以下、1 以上なら 1 行少ない */
  listRows: SheetListRow[];
  /** 入りきらずに省いた、古い側の件数 */
  omittedCount: number;
  /** SHEET_NOTE */
  note: string;
}

/** 1 枚（SheetSvg）の viewBox の大きさ。A4 縦の比 */
export const SHEET_SIZE: Size = { width: 420, height: 594 };
/** 1 枚の中のグラフの余白 */
const SHEET_CHART_MARGINS: ChartMargins = { top: 80, right: 24, bottom: 304, left: 48 };

/** 項目どうしをつなぐ区切り（全角スペース 1 つ） */
const SEPARATOR = '　';

/** ASCII のうち、英大文字のほかに幅が広い文字（全角 1 文字ぶんと見積もる） */
const WIDE_ASCII_CHARS = 'mw@%';

/** 1 文字（コードポイント）の幅の見積もりを、10 倍の整数で返す（全角 1 文字 = 10） */
function charTenths(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x20 && code <= 0x7e) {
    const isUpperCase = code >= 0x41 && code <= 0x5a;
    return isUpperCase || WIDE_ASCII_CHARS.includes(char) ? 10 : 6;
  }
  // 半角カナ
  if (code >= 0xff61 && code <= 0xff9f) return 6;
  return 10;
}

/**
 * 文字の幅の見積もり（全角 1 文字 = 1）。はみ出さない側に倒してある。
 * ASCII は、英大文字と m・w・@・% が 1、ほかは 0.6。半角カナは 0.6。それ以外は 1。
 * 小数の誤差を出さないよう、10 倍の整数で足してから 10 で割る。
 */
export function textUnits(s: string): number {
  let tenths = 0;
  for (const char of s) tenths += charTenths(char);
  return tenths / 10;
}

/**
 * maxUnits を超えないように、コードポイントごとに前から詰めて折り返す。'' は ['']。
 * 1 文字足すと超えるときに、その文字から次の行にする（1 行には必ず 1 文字は入れる）。
 * 2 行目からの行頭の空白（半角・全角）は落とす。行末の空白はそのまま。空の行は作らない。
 */
export function wrapText(s: string, maxUnits: number): string[] {
  const lines: string[] = [];
  let line = '';
  let lineTenths = 0;
  for (const char of s) {
    const tenths = charTenths(char);
    if (line !== '' && (lineTenths + tenths) / 10 > maxUnits) {
      lines.push(line);
      line = '';
      lineTenths = 0;
    }
    const isLeadingSpace = line === '' && lines.length > 0 && (char === ' ' || char === SEPARATOR);
    if (isLeadingSpace) continue;
    line += char;
    lineTenths += tenths;
  }
  if (line !== '' || lines.length === 0) lines.push(line);
  return lines;
}

/**
 * 期間の見出しを作る。終わりは endMs の前日。
 * 同じ年なら終わりの年を省き、年が違えば両方に年を付ける。1 日だけなら始まりだけを出す。
 */
function formatPeriodLabel(period: Period): string {
  const start = new Date(period.startMs);
  const daysText = `${SEPARATOR}${period.days} 日分`;
  if (period.days === 1) return `${formatFullDate(start)}${daysText}`;
  const end = addDays(new Date(period.endMs), -1);
  const isSameYear = start.getFullYear() === end.getFullYear();
  return `${formatFullDate(start)}〜${formatFullDate(end, !isSameYear)}${daysText}`;
}

/** 時刻が何日目に当たるかを返す（0 始まり）。dayStarts は各日のローカル 0 時。どの日より前なら -1 */
function dayIndexOf(atMs: number, dayStarts: number[]): number {
  let index = -1;
  dayStarts.forEach((startMs, i) => {
    if (startMs <= atMs) index = i;
  });
  return index;
}

/** 症状の表を作る。その日に、その症状を持つ記録が 1 件でもあれば true */
function buildSymptomRows(entries: Entry[], dayStarts: number[]): SheetSymptomRow[] {
  const dayIndexes = entries.map((entry) => dayIndexOf(new Date(entry.at).getTime(), dayStarts));
  return SYMPTOM_TAGS.map((tag) => ({
    tag,
    label: SYMPTOM_LABELS[tag],
    marks: dayStarts.map((_, day) => entries.some((entry, i) => dayIndexes[i] === day && entry.symptoms.includes(tag))),
  }));
}

/** 一覧の 1 件を作る。体温、解熱剤、メモを、ある分だけこの順につなぎ、決まった幅で折り返す */
function toListRow(entry: Entry): SheetListRow {
  const parts: string[] = [];
  if (entry.tempTenths !== null) parts.push(`${formatTemperature(entry.tempTenths)}℃`);
  if (entry.antipyretic !== null) parts.push(`解熱剤（${ANTIPYRETIC_LABELS[entry.antipyretic]}）`);
  if (entry.memo !== '') parts.push(entry.memo);
  const text = parts.join(SEPARATOR);
  return {
    entryId: entry.id,
    atLabel: formatDateTime(new Date(entry.at)),
    text,
    lines: wrapText(text, SHEET_LIST_LINE_UNITS),
  };
}

/**
 * 一覧に載せる記録を選ぶ。allRows は時刻の昇順。
 * 折り返した後の行数の合計が SHEET_LIST_MAX_LINES 以下なら、全部を載せる。
 * 超えるなら、1 行を「ほか n 件」に使い、新しい記録から古いほうへ、残りの行数に入る間だけ取る。
 * 入らない記録に当たったら、そこで止める（それより古い短い記録は拾わない）。
 */
function fitListRows(allRows: SheetListRow[]): { listRows: SheetListRow[]; omittedCount: number } {
  const totalLines = allRows.reduce((sum, row) => sum + row.lines.length, 0);
  if (totalLines <= SHEET_LIST_MAX_LINES) return { listRows: allRows, omittedCount: 0 };

  const usableLines = SHEET_LIST_MAX_LINES - 1;
  let usedLines = 0;
  let firstKept = allRows.length;
  while (firstKept > 0 && usedLines + allRows[firstKept - 1].lines.length <= usableLines) {
    firstKept -= 1;
    usedLines += allRows[firstKept].lines.length;
  }
  return { listRows: allRows.slice(firstKept), omittedCount: firstKept };
}

/**
 * A4 1 枚に載せる中身を組み立てる。描かない。期間の外の記録は入れない。
 * 一覧は、解熱剤がある記録か、メモが空でない記録。文字は切らずに折り返し、入りきらない古い記録を省く。
 */
export function buildSheetModel(childName: string, entries: Entry[], period: Period, now: Date): SheetModel {
  const inPeriod = entriesInPeriod(entries, period);
  const chart = buildChartModel(inPeriod, period, SHEET_SIZE, SHEET_CHART_MARGINS);

  const allRows = inPeriod.filter((entry) => entry.antipyretic !== null || entry.memo !== '').map(toListRow);
  const { listRows, omittedCount } = fitListRows(allRows);

  return {
    childName,
    periodLabel: formatPeriodLabel(period),
    createdLabel: `作った日時${SEPARATOR}${formatDateTime(now)}`,
    period,
    dayLabels: chart.days.map((day) => day.label),
    chart,
    symptomRows: buildSymptomRows(
      inPeriod,
      chart.days.map((day) => day.startMs),
    ),
    listRows,
    omittedCount,
    note: SHEET_NOTE,
  };
}
