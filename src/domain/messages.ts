import { formatDateTime, formatTime } from './datetime';
import { formatTemperature } from './temperature';
import type { AntipyreticRoute, Entry, SymptomTag } from './types';

export const APP_NAME = '発熱記録（仮）';
export const SYMPTOM_LABELS: Record<SymptomTag, string> = { cough: '咳', runnyNose: '鼻水', soreThroat: 'のどの痛み', vomiting: '嘔吐', diarrhea: '下痢', stomachache: '腹痛', fatigue: 'だるさ' };
export const ANTIPYRETIC_LABELS: Record<AntipyreticRoute, string> = { oral: '飲み薬', suppository: '坐薬' };
export const N1 = '記録は、この端末の、このブラウザの中だけに保存します。ほかの端末には引き継がれません。';
export const N2 = 'ブラウザのデータを消したときや、長く開かなかったときに、記録が消えることがあります。大事な記録は「書き出し」でファイルに残してください。';
export const N3 = 'このアプリは、診断や、受診が必要かどうかの判定をしません。';
export const N4 = '同じ端末を使う人には、記録が見えます。';
export const N5 = '何人が開いたかを数えるために、開いたことを公開先に送ります（時刻、端末やブラウザの種類、国や地域など）。入れた記録は送りません。';
export const NOTES = [N1, N2, N3, N4, N5] as const;
export const I3_NO_RECORDS = 'まだ記録がありません。「入力」から始めてください。';
export const E1_TEMP_RANGE = '35.0〜42.0 の間で入れてください。';
export const E2_FUTURE_TIME = 'これから先の時刻は記録できません。';
export const E4_CHILD_LIMIT = '子どもは 3 人まで登録できます。';
export const E6_SAVE_FAILED = '記録を保存できませんでした。ブラウザの空きと設定を確かめてください。';
export const E7_BAD_FILE = 'このファイルは読み込めません。このアプリで書き出したファイルを選んでください。';
export const E8_NEWER_FILE = 'このファイルは新しい版で作られています。アプリを開き直してから、もう一度試してください。';
export const E9_TOO_MANY_CHILDREN = '読み込むと子どもが 3 人を超えるため、読み込めません。';
export const EB_BROKEN_DATA = '保存してある記録を読めませんでした。記録は消していません。';
export const EC_CHANGED_ELSEWHERE = 'ほかの画面で記録が変わっていたので、読み直しました。もう一度やり直してください。';
export const SHEET_NOTE = 'このアプリは診断や判定をしません。記録は保護者が入力したものです。';
export const TEMP_EMPTY_DISPLAY = '– –.–';
export const B1_LINE = 'LINE の中で開いています。記録が残らないことがあります。Safari か Chrome で開いてください。';
export const B1_OTHER = 'アプリの中のブラウザで開いています。記録が残らないことがあります。Safari か Chrome で開いてください。';
export const S4_IOS_PRINT_HINT = '印刷の画面が出ないときは、「画像で保存・共有」から「プリント」を選んでください。';

/** 全角スペース（U+3000）。目で見分けにくいので、エスケープで書く */
const FULL_WIDTH_SPACE = '\u3000';

/**
 * I1。記録した直後に出す文。時刻と中身の間は全角スペース 1 つ（下の例では ␣ と書く）。
 * 例: 「14:32␣38.5℃ を記録しました」「20:30␣解熱剤（飲み薬）を記録しました」「09:10␣症状・メモを記録しました」
 */
export function i1Recorded(entry: Entry): string {
  const time = formatTime(new Date(entry.at));
  if (entry.tempTenths !== null) {
    return `${time}${FULL_WIDTH_SPACE}${formatTemperature(entry.tempTenths)}℃ を記録しました`;
  }
  if (entry.antipyretic !== null) {
    return `${time}${FULL_WIDTH_SPACE}解熱剤（${ANTIPYRETIC_LABELS[entry.antipyretic]}）を記録しました`;
  }
  return `${time}${FULL_WIDTH_SPACE}症状・メモを記録しました`;
}

/** I2。skipped が 0 なら「12 件を足しました。」、1 以上なら「12 件を足しました。3 件は同じ記録なので飛ばしました。」 */
export function i2Imported(added: number, skipped: number): string {
  const addedText = `${added} 件を足しました。`;
  return skipped > 0 ? `${addedText}${skipped} 件は同じ記録なので飛ばしました。` : addedText;
}

/** C1。例: 「12/23(水) 14:20 の記録を消します。元に戻せません。」 */
export function c1DeleteEntry(entry: Entry): string {
  return `${formatDateTime(new Date(entry.at))} の記録を消します。元に戻せません。`;
}

/** C2。例: 「「たろう」と、その記録 11 件を消します。元に戻せません。」 */
export function c2DeleteChild(displayName: string, entryCount: number): string {
  return `「${displayName}」と、その記録 ${entryCount} 件を消します。元に戻せません。`;
}

/** C3。例: 「ファイルの中の「たろう」は、この端末の「たろう」と同じ子ですか。」 */
export function c3SameChild(displayName: string): string {
  return `ファイルの中の「${displayName}」は、この端末の「${displayName}」と同じ子ですか。`;
}

/** 名前が空の子どもに出す名前。例: 「こども 1」（半角スペース 1 つ） */
export function childFallbackName(n: number): string {
  return `こども ${n}`;
}

/** 1 枚の一覧に入りきらなかった件数。一覧の一番上（古い側）に出す。例: 「ほか 3 件（これより前の記録）」 */
export function sheetOmitted(n: number): string {
  return `ほか ${n} 件（これより前の記録）`;
}
