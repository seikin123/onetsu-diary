/** 制御文字（U+0000〜U+001F と U+007F。改行とタブを含む）の文字コードか */
function isControlCode(code: number): boolean {
  return code <= 0x1f || code === 0x7f;
}

/**
 * 制御文字を、1 つずつ半角スペース 1 つに置き換える。
 * 保存する文字（メモ、呼び名）は、必ずこれを通す。読む側（parseAppData）は、制御文字のある記録を読まないため。
 */
export function replaceControlChars(text: string): string {
  let result = '';
  for (const char of text) {
    result += isControlCode(char.codePointAt(0) ?? 0) ? ' ' : char;
  }
  return result;
}
