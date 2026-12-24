import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { IMPORT_MAX_BYTES } from '../domain/limits';
import {
  E7_BAD_FILE,
  E8_NEWER_FILE,
  E9_TOO_MANY_CHILDREN,
  N5,
  NOTES,
  c2DeleteChild,
  i2Imported,
} from '../domain/messages';
import type { AppData } from '../domain/types';
import { serializeBackup } from '../storage/backup';
import {
  APP_NOW,
  installAppTestHooks,
  seedStorage,
  storedData,
  storedRaw,
  tabButton,
} from '../test/helpers/app';
import { isoAt, makeChild, makeData, makeEntry, sortById } from '../test/helpers/fixtures';

/*
 * 設定の画面（S5）の決まりを、App を通して確かめる。
 * 子どもの行は <li class="child-row">、読み込みの結果は role="status"、読み込みの誤りは role="alert"。
 */

installAppTestHooks();

const taro = makeChild({ id: 'c1', name: 'たろう' });
const hana = makeChild({ id: 'c2', name: 'はな' });
const jiro = makeChild({ id: 'c3', name: 'じろう' });
const yuki = makeChild({ id: 'x9', name: 'ゆき' });

const e1 = makeEntry({ id: 'e1', childId: 'c1', at: isoAt(2026, 11, 23, 8, 0), tempTenths: 385 });
const e2 = makeEntry({ id: 'e2', childId: 'c1', at: isoAt(2026, 11, 24, 8, 0), tempTenths: 372 });
const hanaEntry = makeEntry({ id: 'h1', childId: 'c2', at: isoAt(2026, 11, 23, 9, 0), tempTenths: 390 });
const yukiEntry = makeEntry({ id: 'y1', childId: 'x9', at: isoAt(2026, 11, 24, 9, 0), tempTenths: 377 });

/** はじめての案内を済ませ、data を保存した状態で App を描き、設定の画面を開く */
async function openSettings(data: AppData): Promise<UserEvent> {
  seedStorage(data);
  const user = userEvent.setup();
  render(<App />);
  await user.click(tabButton('設定'));
  return user;
}

/** その名前の子どもの行（<li class="child-row">）を返す。1 つでなければ、その場でテストを落とす */
function childRow(name: string): HTMLElement {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('li.child-row')).filter((row) =>
    (row.textContent ?? '').includes(name),
  );
  if (rows.length !== 1) {
    throw new Error(`「${name}」の行が ${rows.length} 個あります（1 個のはず）`);
  }
  return rows[0];
}

/** 「読み込むファイル」の欄に、中身が parts のファイルを渡す */
async function importFile(user: UserEvent, parts: BlobPart[]): Promise<void> {
  const file = new File(parts, 'netsu-kiroku-2026-12-24.json', { type: 'application/json' });
  await user.upload(screen.getByLabelText('読み込むファイル'), file);
}

describe('設定の画面（注意書き F5-07）', () => {
  it('注意書き 5 点が全部ある', async () => {
    await openSettings(makeData([taro]));

    const shown = document.body.textContent ?? '';

    expect(NOTES.filter((note) => !shown.includes(note))).toEqual([]);
  });

  it('開いたことを公開先に送る知らせ（N5）がある', async () => {
    await openSettings(makeData([taro]));

    const shown = document.body.textContent ?? '';

    expect(shown).toContain(N5);
  });

  it('注意書きを開く見出しは「5 つの注意を読む」', async () => {
    await openSettings(makeData([taro]));

    const summary = document.querySelector('ul.notes')?.closest('details')?.querySelector('summary');

    expect(summary?.textContent).toBe('5 つの注意を読む');
  });
});

describe('設定の画面（子ども）', () => {
  it('呼び名は 10 文字で止まり、11 文字目からは入らない。10 文字のまま保存される', async () => {
    const user = await openSettings(makeData([taro]));
    await user.click(within(childRow('たろう')).getByRole('button', { name: '名前を変える' }));
    const dialog = screen.getByRole('dialog', { name: '呼び名を変える' });
    const nameInput = within(dialog).getByLabelText('呼び名');

    await user.clear(nameInput);
    await user.type(nameInput, 'あいうえおかきくけこさし');

    expect(nameInput).toHaveValue('あいうえおかきくけこ');
    await user.click(within(dialog).getByRole('button', { name: '保存する' }));
    expect(storedData().children.map((child) => child.name)).toEqual(['あいうえおかきくけこ']);
  });

  it('確かめの窓を開いたとき、焦点は「やめる」にある（そのまま Enter を押しても消えない）', async () => {
    const before = makeData([taro, hana], [e1, hanaEntry, e2]);
    const user = await openSettings(before);

    await user.click(within(childRow('たろう')).getByRole('button', { name: '消す' }));
    const confirm = screen.getByRole('dialog', { name: '確かめ' });
    await waitFor(() => {
      expect(within(confirm).getByRole('button', { name: 'やめる' })).toHaveFocus();
    });
    await user.keyboard('{Enter}');

    expect(storedData()).toEqual(before);
  });

  it('子どもの「消す」は、C2 の文で確かめる。「やめる」では消えず、「消す」で、その子と、その子の記録が消える', async () => {
    const before = makeData([taro, hana], [e1, hanaEntry, e2]);
    const user = await openSettings(before);

    await user.click(within(childRow('たろう')).getByRole('button', { name: '消す' }));
    const confirm = screen.getByRole('dialog', { name: '確かめ' });
    const confirmText = confirm.textContent ?? '';
    const storedBeforeAnswer = storedData();
    await user.click(within(confirm).getByRole('button', { name: 'やめる' }));
    const storedAfterCancel = storedData();

    await user.click(within(childRow('たろう')).getByRole('button', { name: '消す' }));
    await user.click(within(screen.getByRole('dialog', { name: '確かめ' })).getByRole('button', { name: '消す' }));

    expect({
      confirmShowsC2: confirmText.includes(c2DeleteChild('たろう', 2)),
      storedBeforeAnswer,
      storedAfterCancel,
      storedAfterDelete: storedData(),
    }).toEqual({
      confirmShowsC2: true,
      storedBeforeAnswer: before,
      storedAfterCancel: before,
      storedAfterDelete: makeData([hana], [hanaEntry]),
    });
  });
});

describe('設定の画面（ファイルから読み込む F5-02〜F5-05）', () => {
  /** 子どもが 3 人いる端末 */
  const threeChildren = makeData([taro, hana, jiro], [e1, hanaEntry]);

  it.each([
    { name: 'JSON でないファイル', message: E7_BAD_FILE, text: 'これは JSON ではない{' },
    {
      name: '新しい版（schemaVersion 2）のファイル',
      message: E8_NEWER_FILE,
      text: JSON.stringify({ ...JSON.parse(serializeBackup(makeData([taro], [e1, e2]), APP_NOW)), schemaVersion: 2 }),
    },
    {
      name: '読み込むと子どもが 4 人になるファイル',
      message: E9_TOO_MANY_CHILDREN,
      text: serializeBackup(makeData([yuki], [yukiEntry]), APP_NOW),
    },
  ])('$name を選ぶと、理由の文が出て、保存先は変わらない', async ({ message, text }) => {
    const user = await openSettings(threeChildren);
    const before = storedRaw();

    await importFile(user, [text]);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect({ storedUnchanged: storedRaw() === before, stored: storedData() }).toEqual({
      storedUnchanged: true,
      stored: threeChildren,
    });
  });

  it('書き出したファイルを選ぶと、無い記録だけを足し、足した件数と飛ばした件数を role="status" に出す', async () => {
    const user = await openSettings(makeData([taro], [e1]));

    await importFile(user, [serializeBackup(makeData([taro], [e1, e2]), APP_NOW)]);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(i2Imported(1, 1));
    });
    expect({ children: storedData().children, entries: sortById(storedData().entries) }).toEqual({
      children: [taro],
      entries: [e1, e2],
    });
  });

  it('大きさが上限（10 MiB）を超えるファイルは、中身が正しくても読まずに、E7 の文を出す', async () => {
    const user = await openSettings(makeData([taro], [e1]));
    const before = storedRaw();
    const validText = serializeBackup(makeData([taro], [e1, e2]), APP_NOW);

    // JSON の後ろの空白は読めるので、読んでしまう実装なら、この中身は読み込みに成功する
    await importFile(user, [validText, ' '.repeat(IMPORT_MAX_BYTES)]);

    expect(await screen.findByRole('alert')).toHaveTextContent(E7_BAD_FILE);
    expect({ storedUnchanged: storedRaw() === before, entries: storedData().entries }).toEqual({
      storedUnchanged: true,
      entries: [e1],
    });
  });
});
