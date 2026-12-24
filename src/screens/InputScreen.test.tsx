import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import {
  APP_NOW_ISO,
  childTab,
  installAppTestHooks,
  pressDigits,
  seedStorage,
  storedData,
  tabButton,
} from '../test/helpers/app';
import { makeChild, makeData } from '../test/helpers/fixtures';

/*
 * 入力の画面（S1）と、そこから開く小窓（M1・M2）の決まりを、App を通して確かめる。
 * 画面に出ている時刻の文字には頼らず、「その後に記録した 1 件が、どの時刻で保存されたか」で確かめる。
 */

installAppTestHooks();

/** 変えた先の時刻。2026-12-24(木) 08:05（「いま」の 14:32 より前） */
const EARLIER_VALUE = '2026-12-24T08:05';
const EARLIER_ISO = new Date(2026, 11, 24, 8, 5).toISOString();

/** かな 40 文字 */
const MEMO_40 = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらり';

/** M1 を開き、時刻の欄を value に変えて「決める」を押す */
async function changeTimeTo(user: UserEvent, value: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: '時刻を変える' }));
  const dialog = screen.getByRole('dialog', { name: '時刻を変える' });
  fireEvent.change(within(dialog).getByLabelText('時刻'), { target: { value } });
  await user.click(within(dialog).getByRole('button', { name: '決める' }));
}

/** 保存された記録を、体温と時刻の組で、体温の小さい順に返す */
function storedTempsAndTimes(): Array<{ tempTenths: number | null; at: string }> {
  return storedData()
    .entries.map(({ tempTenths, at }) => ({ tempTenths, at }))
    .sort((a, b) => (a.tempTenths ?? 0) - (b.tempTenths ?? 0));
}

describe('入力の画面（時刻を変える M1）', () => {
  it('変えた時刻で 1 件記録すると、その時刻で保存され、次の 1 件は「いま」で保存される', async () => {
    seedStorage();
    const user = userEvent.setup();
    render(<App />);

    await changeTimeTo(user, EARLIER_VALUE);
    await pressDigits(user, '372');
    await pressDigits(user, '385');

    expect(storedTempsAndTimes()).toEqual([
      { tempTenths: 372, at: EARLIER_ISO },
      { tempTenths: 385, at: APP_NOW_ISO },
    ]);
  });

  it('変えた時刻は、子どもを切り替えても残り、切り替えた先の子の記録に使われる', async () => {
    const taro = makeChild({ id: 'c1', name: 'たろう' });
    const hana = makeChild({ id: 'c2', name: 'はな' });
    seedStorage(makeData([taro, hana]));
    const user = userEvent.setup();
    render(<App />);

    await changeTimeTo(user, EARLIER_VALUE);
    await user.click(childTab('はな'));
    await pressDigits(user, '372');

    expect(storedData().entries.map(({ childId, tempTenths, at }) => ({ childId, tempTenths, at }))).toEqual([
      { childId: 'c2', tempTenths: 372, at: EARLIER_ISO },
    ]);
  });

  it('変えた時刻は、ほかのタブへ移って戻ると「いま」に戻る', async () => {
    seedStorage();
    const user = userEvent.setup();
    render(<App />);

    await changeTimeTo(user, EARLIER_VALUE);
    await user.click(tabButton('記録'));
    await user.click(tabButton('入力'));
    await pressDigits(user, '372');

    expect(storedTempsAndTimes()).toEqual([{ tempTenths: 372, at: APP_NOW_ISO }]);
  });

  it('M1 を開いて、時刻の欄を変えずに「決める」を押しても、時刻は「いま」のまま（3 分後の記録は 3 分後の時刻になる）', async () => {
    seedStorage();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: '時刻を変える' }));
    await user.click(
      within(screen.getByRole('dialog', { name: '時刻を変える' })).getByRole('button', { name: '決める' }),
    );
    vi.setSystemTime(new Date(2026, 11, 24, 14, 35));
    await pressDigits(user, '385');

    expect(storedTempsAndTimes()).toEqual([{ tempTenths: 385, at: '2026-12-24T05:35:00.000Z' }]);
  });
});

describe('入力の画面（小窓を開いたときの焦点）', () => {
  it.each([
    { name: '時刻を変える（M1）', button: '時刻を変える', label: '時刻を変える' },
    { name: '症状・メモ（M2）', button: '症状・メモを記録', label: '症状・メモ' },
  ])('小窓「$name」を開くと、焦点は中の欄やボタンでなく、窓そのものに移る', async ({ button, label }) => {
    seedStorage();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: button }));

    const dialog = screen.getByRole('dialog', { name: label });
    await waitFor(() => {
      expect(dialog).toHaveFocus();
    });
    expect(dialog).toHaveAttribute('tabindex', '-1');
  });
});

describe('入力の画面（症状・メモ M2）', () => {
  it('メモは 40 文字で止まり、41 文字目からは入らない。残りは「40 / 40」と出て、40 文字のまま保存される', async () => {
    seedStorage();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: '症状・メモを記録' }));
    const dialog = screen.getByRole('dialog', { name: '症状・メモ' });
    const memo = within(dialog).getByLabelText('メモ');

    await user.type(memo, `${MEMO_40}わをん`);

    expect(memo).toHaveValue(MEMO_40);
    expect(dialog).toHaveTextContent('40 / 40');
    await user.click(within(dialog).getByRole('button', { name: '記録する' }));
    expect(storedData().entries.map((entry) => entry.memo)).toEqual([MEMO_40]);
  });

  it('タブ入りのメモ（貼り付け）を記録しても、タブは半角スペースで保存され、描き直しても「壊れた記録」の窓は出ず、記録が読める', async () => {
    seedStorage();
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByRole('button', { name: '症状・メモを記録' }));
    const dialog = screen.getByRole('dialog', { name: '症状・メモ' });
    fireEvent.change(within(dialog).getByLabelText('メモ'), { target: { value: '朝ごはん\tを半分食べた' } });
    await user.click(within(dialog).getByRole('button', { name: '記録する' }));
    view.unmount();

    render(<App />);
    await user.click(tabButton('記録'));

    expect({
      brokenDialog: screen.queryByRole('dialog', { name: '壊れた記録' }),
      storedMemos: storedData().entries.map((entry) => entry.memo),
    }).toEqual({ brokenDialog: null, storedMemos: ['朝ごはん を半分食べた'] });
    expect(document.body).toHaveTextContent('朝ごはん を半分食べた');
  });
});
