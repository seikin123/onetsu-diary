import { within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, vi } from 'vitest';
import { ONBOARDED_KEY, STORAGE_KEY } from '../../domain/limits';
import type { AppData } from '../../domain/types';
import { load } from '../../storage/repository';

/** 画面のテストの中の「いま」。2026-12-24(木) 14:32（UTC では 05:32） */
export const APP_NOW = new Date(2026, 11, 24, 14, 32);
export const APP_NOW_ISO = '2026-12-24T05:32:00.000Z';

/**
 * 画面のテストの前後の決まりごとを入れる（テストファイルの一番上で 1 回呼ぶ）。
 * 前: localStorage を空にし、Date だけを APP_NOW に固定する（タイマーまで作り物にすると userEvent が止まる）。
 * 後: 作り物（spy）と時刻を元に戻し、localStorage を空にする。
 */
export function installAppTestHooks(): void {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(APP_NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    window.localStorage.clear();
  });
}

/** はじめての案内を済ませた状態にする。data を渡すと、保存してある記録として入れる */
export function seedStorage(data?: AppData): void {
  window.localStorage.setItem(ONBOARDED_KEY, '1');
  if (data !== undefined) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}

/** 保存先（STORAGE_KEY）に入っている文字列そのまま */
export function storedRaw(): string | null {
  return window.localStorage.getItem(STORAGE_KEY);
}

/** 保存先のデータを読む。読めなければ、その場でテストを落とす */
export function storedData(): AppData {
  const result = load(window.localStorage);
  if (result.kind !== 'ok') {
    throw new Error(`保存された記録を読めません（load の結果: ${result.kind}）`);
  }
  return result.data;
}

/** 数字キーを、渡した順に 1 つずつ押す。root を渡すと、その中の画面だけを触る */
export async function pressDigits(
  user: UserEvent,
  digits: string,
  root: HTMLElement = document.body,
): Promise<void> {
  for (const digit of digits) {
    await user.click(within(root).getByRole('button', { name: digit }));
  }
}

/** 画面の切り替えのタブ（<nav aria-label="画面の切り替え">）の中のボタン */
export function tabButton(label: string, root: HTMLElement = document.body): HTMLElement {
  return within(within(root).getByRole('navigation', { name: '画面の切り替え' })).getByRole('button', {
    name: label,
  });
}

/** 子どもの切り替え（<div role="group" aria-label="子ども">）の中の、その名前のボタン */
export function childTab(name: string, root: HTMLElement = document.body): HTMLElement {
  return within(within(root).getByRole('group', { name: '子ども' })).getByRole('button', { name });
}
