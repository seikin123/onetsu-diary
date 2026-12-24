import type { Environment } from './env';

/** 保存が始まる前に URL を消さないための待ち時間（ミリ秒） */
const REVOKE_DELAY_MS = 40_000;

/** Blob を、指定の名前で端末に保存させる（見えないリンクを押す） */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/** 利用者が共有の画面を閉じたときの例外か */
function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

/**
 * 文字列をファイルとして保存させる。
 * mime を省いたときは、名前が .json で終われば application/json、ほかは text/plain にする。
 */
export function downloadTextFile(fileName: string, text: string, mime?: string): void {
  const type = mime ?? (fileName.toLowerCase().endsWith('.json') ? 'application/json' : 'text/plain;charset=utf-8');
  downloadBlob(new Blob([text], { type }), fileName);
}

/** 選ばれたファイルを文字列として読む。読めなければ reject する */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ファイルを文字として読めませんでした'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('ファイルを読めませんでした'));
    reader.readAsText(file);
  });
}

/**
 * env.canShareFiles なら navigator.share({ files }) で共有の画面を出す。
 * 共有が使えない・失敗した（AbortError 以外）ときは、ファイルとして保存させる。
 * 利用者が共有をやめたら 'cancelled'。
 */
export async function shareOrDownloadBlob(
  blob: Blob,
  fileName: string,
  env: Environment,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (env.canShareFiles) {
    try {
      const file = new File([blob], fileName, { type: blob.type });
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
      // ほかの失敗は、下の保存に回す
    }
  }
  downloadBlob(blob, fileName);
  return 'downloaded';
}
