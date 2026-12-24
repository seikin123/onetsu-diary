import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { c1DeleteEntry } from '../domain/messages';
import { childTab, installAppTestHooks, seedStorage, storedData, tabButton } from '../test/helpers/app';
import { isoAt, makeChild, makeData, makeEntry } from '../test/helpers/fixtures';

/*
 * 記録の画面（S2）と、そこから開く小窓（M4）の決まりを、App を通して確かめる。
 * 記録の行は <button class="record-row">、日の見出しは <h2 class="day-heading">。
 */

installAppTestHooks();

const taro = makeChild({ id: 'c1', name: 'たろう' });
const hana = makeChild({ id: 'c2', name: 'はな' });

/** 記録の行を、上から順に、時刻と体温の文字にまとめる */
function rowSummaries(): Array<{ time: string | null; temp: string | null }> {
  return Array.from(document.querySelectorAll('.record-row')).map((row) => {
    const text = row.textContent ?? '';
    return {
      time: /\d{2}:\d{2}/.exec(text)?.[0] ?? null,
      temp: /(\d{2}\.\d)\s?℃/.exec(text)?.[1] ?? null,
    };
  });
}

/** 記録の画面を開き、上から index 番目の行を押して、「記録を直す」の小窓を返す */
async function openEditSheet(user: UserEvent, index = 0): Promise<HTMLElement> {
  await user.click(tabButton('記録'));
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.record-row'));
  await user.click(rows[index]);
  return screen.getByRole('dialog', { name: '記録を直す' });
}

describe('記録の画面（一覧）', () => {
  it('選んでいる子どもの記録だけが出て、子どもを切り替えると、その子の記録だけになる', async () => {
    seedStorage(
      makeData(
        [taro, hana],
        [
          makeEntry({ id: 't1', childId: 'c1', at: isoAt(2026, 11, 24, 7, 30), tempTenths: 372 }),
          makeEntry({ id: 'h1', childId: 'c2', at: isoAt(2026, 11, 24, 10, 0), tempTenths: 399 }),
          makeEntry({ id: 't2', childId: 'c1', at: isoAt(2026, 11, 24, 14, 0), tempTenths: 385 }),
        ],
      ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(tabButton('記録'));
    const taroRows = rowSummaries();

    await user.click(childTab('はな'));

    expect({ taroRows, hanaRows: rowSummaries() }).toEqual({
      taroRows: [
        { time: '14:00', temp: '38.5' },
        { time: '07:30', temp: '37.2' },
      ],
      hanaRows: [{ time: '10:00', temp: '39.9' }],
    });
  });

  it('日の見出しは新しい日が上、日の中の行も新しい順に並ぶ（保存の並びには頼らない）', async () => {
    seedStorage(
      makeData(
        [taro],
        [
          makeEntry({ id: 'e3', at: isoAt(2026, 11, 23, 14, 20), tempTenths: 389 }),
          makeEntry({ id: 'e1', at: isoAt(2026, 11, 22, 20, 15), tempTenths: 392 }),
          makeEntry({ id: 'e5', at: isoAt(2026, 11, 24, 14, 0), tempTenths: 385 }),
          makeEntry({ id: 'e2', at: isoAt(2026, 11, 23, 7, 45), tempTenths: 376 }),
          makeEntry({ id: 'e4', at: isoAt(2026, 11, 24, 7, 30), tempTenths: 372 }),
        ],
      ),
    );
    const user = userEvent.setup();
    render(<App />);

    await user.click(tabButton('記録'));

    expect({
      headings: Array.from(document.querySelectorAll('.day-heading')).map((heading) => heading.textContent),
      rows: rowSummaries(),
    }).toEqual({
      headings: ['12/24(木)', '12/23(水)', '12/22(火)'],
      rows: [
        { time: '14:00', temp: '38.5' },
        { time: '07:30', temp: '37.2' },
        { time: '14:20', temp: '38.9' },
        { time: '07:45', temp: '37.6' },
        { time: '20:15', temp: '39.2' },
      ],
    });
  });
});

describe('記録の画面（記録を直す M4）', () => {
  /** 秒とミリ秒まで入った時刻の記録（2026-12-24 14:30:45.678） */
  const original = makeEntry({
    id: 'e1',
    childId: 'c1',
    at: '2026-12-24T05:30:45.678Z',
    tempTenths: 389,
    symptoms: ['cough'],
  });

  it('時刻の欄に触らずにメモを足して保存すると、時刻は秒とミリ秒まで元のまま、メモだけが変わる', async () => {
    seedStorage(makeData([taro], [original]));
    const user = userEvent.setup();
    render(<App />);
    const dialog = await openEditSheet(user);

    await user.type(within(dialog).getByLabelText('メモ'), 'よく寝た');
    await user.click(within(dialog).getByRole('button', { name: '保存する' }));

    expect(storedData().entries).toEqual([{ ...original, memo: 'よく寝た' }]);
  });

  it('「この記録を消す」は、C1 の文で確かめる。「やめる」では消えず、「消す」で消える', async () => {
    seedStorage(makeData([taro], [original]));
    const user = userEvent.setup();
    render(<App />);
    const dialog = await openEditSheet(user);

    await user.click(within(dialog).getByRole('button', { name: 'この記録を消す' }));
    const confirm = screen.getByRole('dialog', { name: '確かめ' });
    const confirmText = confirm.textContent ?? '';
    const storedBeforeAnswer = storedData().entries;
    await user.click(within(confirm).getByRole('button', { name: 'やめる' }));
    const storedAfterCancel = storedData().entries;

    // 「やめる」の後、小窓が閉じていれば開き直す（閉じるかどうかは決まりが無い）
    const reopened = screen.queryByRole('dialog', { name: '記録を直す' }) ?? (await openEditSheet(user));
    await user.click(within(reopened).getByRole('button', { name: 'この記録を消す' }));
    await user.click(within(screen.getByRole('dialog', { name: '確かめ' })).getByRole('button', { name: '消す' }));

    expect({
      confirmShowsC1: confirmText.includes(c1DeleteEntry(original)),
      storedBeforeAnswer,
      storedAfterCancel,
      storedAfterDelete: storedData().entries,
    }).toEqual({
      confirmShowsC1: true,
      storedBeforeAnswer: [original],
      storedAfterCancel: [original],
      storedAfterDelete: [],
    });
  });
});
