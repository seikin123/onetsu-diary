import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { BROKEN_KEY_PREFIX, ONBOARDED_KEY, STORAGE_KEY } from './domain/limits';
import {
  E1_TEMP_RANGE,
  E4_CHILD_LIMIT,
  E6_SAVE_FAILED,
  EB_BROKEN_DATA,
  EC_CHANGED_ELSEWHERE,
  I3_NO_RECORDS,
  N5,
  NOTES,
  TEMP_EMPTY_DISPLAY,
} from './domain/messages';
import {
  APP_NOW_ISO,
  childTab,
  installAppTestHooks,
  pressDigits,
  seedStorage,
  storedData,
  storedRaw,
  tabButton,
} from './test/helpers/app';
import { makeChild, makeData, makeEntry } from './test/helpers/fixtures';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const TAB_LABELS = ['入力', '記録', 'グラフ', '1 枚', '設定'];

installAppTestHooks();

/** 保存された記録を、id と childId を除いた中身で返す */
function storedEntryContents() {
  return storedData().entries.map(({ at, tempTenths, antipyretic, symptoms, memo }) => ({
    at,
    tempTenths,
    antipyretic,
    symptoms,
    memo,
  }));
}

/** BROKEN_KEY_PREFIX で始まるキー（読めなかった中身の写し先）に入っている中身を、全部返す */
function quarantinedContents(): string[] {
  const contents: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key !== null && key.startsWith(BROKEN_KEY_PREFIX)) {
      contents.push(window.localStorage.getItem(key) ?? '');
    }
  }
  return contents;
}

/** 記録の画面の行（.record-row）を、上から順に、体温の文字で返す */
function recordRowTemps(): Array<string | undefined> {
  return Array.from(document.querySelectorAll('.record-row')).map(
    (row) => /(\d{2}\.\d)\s?℃/.exec(row.textContent ?? '')?.[1],
  );
}

/** はじめての案内を済ませた状態にして、App を描く */
function renderAfterOnboarding() {
  seedStorage();
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, view };
}

describe('App（はじめての案内 S0）', () => {
  it('はじめて開くと S0 が出て、「使い始める」を押すと入力の画面（数字キーとタブ）になり、済ませた印が入る', async () => {
    const user = userEvent.setup();
    render(<App />);
    const tabBarBefore = screen.queryByRole('navigation', { name: '画面の切り替え' });
    const markBefore = window.localStorage.getItem(ONBOARDED_KEY);

    await user.click(screen.getByRole('button', { name: '使い始める' }));

    const tabBar = screen.getByRole('navigation', { name: '画面の切り替え' });
    expect({
      tabBarBefore,
      markBefore,
      startButtonAfter: screen.queryByRole('button', { name: '使い始める' }),
      digitKeys: DIGITS.map((digit) => screen.getByRole('button', { name: digit }).textContent),
      tabs: within(tabBar)
        .getAllByRole('button')
        .map((button) => button.textContent),
      markAfter: window.localStorage.getItem(ONBOARDED_KEY),
    }).toEqual({
      tabBarBefore: null,
      markBefore: null,
      startButtonAfter: null,
      digitKeys: DIGITS,
      tabs: TAB_LABELS,
      markAfter: '1',
    });
  });

  it('済ませた印があれば、開いてすぐ入力の画面になり、「入力」のタブが選ばれている', () => {
    renderAfterOnboarding();

    expect({
      startButton: screen.queryByRole('button', { name: '使い始める' }),
      digitKeys: DIGITS.map((digit) => screen.getByRole('button', { name: digit }).textContent),
      currentTabs: TAB_LABELS.filter((label) => tabButton(label).getAttribute('aria-current') === 'page'),
    }).toEqual({ startButton: null, digitKeys: DIGITS, currentTabs: ['入力'] });
  });

  it('はじめての案内には、注意書き 5 点が全部出る', () => {
    render(<App />);

    const shown = document.body.textContent ?? '';

    expect(NOTES.filter((note) => !shown.includes(note))).toEqual([]);
  });

  it('はじめての案内に、開いたことを公開先に送る知らせ（N5）が出る', () => {
    render(<App />);

    const shown = document.body.textContent ?? '';

    expect(shown).toContain(N5);
  });
});

describe('App（入力 S1）', () => {
  it('「3」「8」「5」を押すと、直前の記録に I1 の文が出て、表示が空に戻り、385 の記録が 1 件保存される', async () => {
    const { user } = renderAfterOnboarding();

    await pressDigits(user, '385');

    expect(screen.getByTestId('last-record').textContent).toContain('✓ 14:32　38.5℃ を記録しました');
    expect(screen.getByTestId('temp-display').textContent).toBe(TEMP_EMPTY_DISPLAY);
    expect(storedEntryContents()).toEqual([
      { at: APP_NOW_ISO, tempTenths: 385, antipyretic: null, symptoms: [], memo: '' },
    ]);
    // 記録は、最初から 1 人いる子どものものになる
    const data = storedData();
    expect(data.entries.map((entry) => entry.childId)).toEqual(data.children.map((child) => child.id));
  });

  it('数字を押している途中は、入った数字を左から出す（空 → 「3」 → 「38.」）', async () => {
    const { user } = renderAfterOnboarding();
    const display = screen.getByTestId('temp-display');
    const shown: Array<string | null> = [display.textContent];

    await pressDigits(user, '3');
    shown.push(screen.getByTestId('temp-display').textContent);
    await pressDigits(user, '8');
    shown.push(screen.getByTestId('temp-display').textContent);

    expect(shown).toEqual([TEMP_EMPTY_DISPLAY, '3', '38.']);
  });

  it('「4」「2」「1」を押すと、E1 の文が出て、表示が空に戻り、記録は 0 件のままになる', async () => {
    const { user } = renderAfterOnboarding();

    await pressDigits(user, '421');

    expect(screen.getByRole('alert')).toHaveTextContent(E1_TEMP_RANGE);
    expect({
      display: screen.getByTestId('temp-display').textContent,
      lastRecord: screen.queryByTestId('last-record'),
      entries: storedData().entries,
    }).toEqual({ display: TEMP_EMPTY_DISPLAY, lastRecord: null, entries: [] });
  });

  it('記録した後に「取り消す」を押すと、直前の記録の表示が無くなり、保存された記録が 0 件に戻る', async () => {
    const { user } = renderAfterOnboarding();
    await pressDigits(user, '385');
    const tempsBefore = storedData().entries.map((entry) => entry.tempTenths);

    await user.click(screen.getByRole('button', { name: '取り消す' }));

    expect({
      tempsBefore,
      lastRecord: screen.queryByTestId('last-record'),
      entriesAfter: storedData().entries,
    }).toEqual({ tempsBefore: [385], lastRecord: null, entriesAfter: [] });
  });

  it('「解熱剤を使った」→「飲み薬」で、I1 の文が出て、解熱剤（飲み薬）の記録が 1 件保存される', async () => {
    const { user } = renderAfterOnboarding();

    await user.click(screen.getByRole('button', { name: '解熱剤を使った' }));
    const dialog = screen.getByRole('dialog', { name: '解熱剤の種類' });
    await user.click(within(dialog).getByRole('button', { name: '飲み薬' }));

    expect(screen.getByTestId('last-record').textContent).toContain('✓ 14:32　解熱剤（飲み薬）を記録しました');
    expect(storedEntryContents()).toEqual([
      { at: APP_NOW_ISO, tempTenths: null, antipyretic: 'oral', symptoms: [], memo: '' },
    ]);
  });
});

describe('App（設定 S5・記録 S2・グラフ S3・1 枚 S4）', () => {
  it('設定で「子どもを足す」を 2 回押すと 3 人になり、3 回目は E4 の文が出て 3 人のままになる', async () => {
    const { user } = renderAfterOnboarding();
    await user.click(tabButton('設定'));

    await user.click(screen.getByRole('button', { name: '子どもを足す' }));
    await user.click(screen.getByRole('button', { name: '子どもを足す' }));
    const namesAfterTwo = storedData().children.map((child) => child.name);
    const alertAfterTwo = screen.queryByRole('alert');
    await user.click(screen.getByRole('button', { name: '子どもを足す' }));

    expect(screen.getByRole('alert')).toHaveTextContent(E4_CHILD_LIMIT);
    expect({
      namesAfterTwo,
      alertAfterTwo,
      namesAfterThree: storedData().children.map((child) => child.name),
    }).toEqual({ namesAfterTwo: ['', '', ''], alertAfterTwo: null, namesAfterThree: ['', '', ''] });
  });

  it('記録した後に描き直しても、「記録」のタブにその記録（14:32 の 38.5℃）が出る', async () => {
    const { user, view } = renderAfterOnboarding();
    await pressDigits(user, '385');
    view.unmount();

    render(<App />);
    await user.click(tabButton('記録'));

    expect(tabButton('記録').getAttribute('aria-current')).toBe('page');
    expect(document.body).toHaveTextContent(/14:32.*38\.5\s?℃/);
    expect(document.body).not.toHaveTextContent(I3_NO_RECORDS);
  });

  it('記録が無いとき、「グラフ」と「1 枚」のタブには I3 の文が出る（「入力」のタブには出ない）', async () => {
    const { user } = renderAfterOnboarding();
    const shownOnInput = screen.queryByText(I3_NO_RECORDS);

    await user.click(tabButton('グラフ'));
    const shownOnChart = screen.getByText(I3_NO_RECORDS).textContent;
    await user.click(tabButton('1 枚'));
    const shownOnSheet = screen.getByText(I3_NO_RECORDS).textContent;

    expect({ shownOnInput, shownOnChart, shownOnSheet }).toEqual({
      shownOnInput: null,
      shownOnChart: I3_NO_RECORDS,
      shownOnSheet: I3_NO_RECORDS,
    });
  });
});

describe('App（保存できなかったとき F6-03）', () => {
  it('保存に失敗すると（容量がいっぱい）、E6 の文が出て、数字は残り、保存先も画面の記録も変わらない', async () => {
    const { user } = renderAfterOnboarding();
    const before = storedRaw();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('作り物: 容量がいっぱい', 'QuotaExceededError');
    });

    await pressDigits(user, '385');
    setItem.mockRestore();

    expect(screen.getByRole('alert')).toHaveTextContent(E6_SAVE_FAILED);
    expect({
      display: screen.getByTestId('temp-display').textContent,
      lastRecord: screen.queryByTestId('last-record'),
      storedUnchanged: storedRaw() === before,
      storedEntries: storedData().entries,
    }).toEqual({ display: '38.5', lastRecord: null, storedUnchanged: true, storedEntries: [] });
    await user.click(tabButton('記録'));
    expect(document.body).toHaveTextContent(I3_NO_RECORDS);
  });
});

describe('App（保存してある中身が読めないとき F6-04）', () => {
  const BROKEN = '{"schemaVersion":1,"children":"こわれた"';

  it('壊れた記録の窓と EB の文が出て、保存先の中身はそのまま残る。「新しく始める」を押すと、元の中身を別のキーに写してから始める', async () => {
    seedStorage();
    window.localStorage.setItem(STORAGE_KEY, BROKEN);
    const user = userEvent.setup();
    render(<App />);

    const dialog = screen.getByRole('dialog', { name: '壊れた記録' });
    expect(dialog).toHaveTextContent(EB_BROKEN_DATA);
    expect(storedRaw()).toBe(BROKEN);

    await user.click(within(dialog).getByRole('button', { name: '新しく始める' }));

    expect({
      quarantined: window.localStorage.getItem(`${BROKEN_KEY_PREFIX}${APP_NOW_ISO}`),
      dialogAfter: screen.queryByRole('dialog', { name: '壊れた記録' }),
      childNames: storedData().children.map((child) => child.name),
      entries: storedData().entries,
    }).toEqual({ quarantined: BROKEN, dialogAfter: null, childNames: [''], entries: [] });
  });
});

describe('App（壊れた記録の窓を出している間に、保存先が変わったとき §9-10 I）', () => {
  const BROKEN_AT_START = '{"schemaVersion":1,"children":"開いたときの中身"';
  const BROKEN_LATER = '{"schemaVersion":1,"children":"後から入った中身"';

  it('保存先が別の読めない中身に変わったら、「新しく始める」は、押したときに保存先にあった中身を別のキーに写す', async () => {
    seedStorage();
    window.localStorage.setItem(STORAGE_KEY, BROKEN_AT_START);
    const user = userEvent.setup();
    render(<App />);
    const dialog = screen.getByRole('dialog', { name: '壊れた記録' });

    window.localStorage.setItem(STORAGE_KEY, BROKEN_LATER);
    await user.click(within(dialog).getByRole('button', { name: '新しく始める' }));

    expect({
      quarantined: quarantinedContents(),
      dialogAfter: screen.queryByRole('dialog', { name: '壊れた記録' }),
      childNames: storedData().children.map((child) => child.name),
      entries: storedData().entries,
    }).toEqual({ quarantined: [BROKEN_LATER], dialogAfter: null, childNames: [''], entries: [] });
  });

  it('保存先が読める中身に変わったら、「新しく始める」は、別のキーに写しも上書きもせず、その記録で通常の画面にする', async () => {
    const readable = JSON.stringify(
      makeData([makeChild({ id: 'c1', name: 'たろう' })], [makeEntry({ id: 'e1', childId: 'c1', tempTenths: 385 })]),
    );
    seedStorage();
    window.localStorage.setItem(STORAGE_KEY, BROKEN_AT_START);
    const user = userEvent.setup();
    render(<App />);
    const dialog = screen.getByRole('dialog', { name: '壊れた記録' });

    window.localStorage.setItem(STORAGE_KEY, readable);
    await user.click(within(dialog).getByRole('button', { name: '新しく始める' }));

    expect({
      stored: storedRaw(),
      quarantined: quarantinedContents(),
      dialogAfter: screen.queryByRole('dialog', { name: '壊れた記録' }),
    }).toEqual({ stored: readable, quarantined: [], dialogAfter: null });
    await user.click(tabButton('記録'));
    expect(recordRowTemps()).toEqual(['38.5']);
  });
});

describe('App（正常に開いた後で、保存先が読めない中身や空に変わったとき §9-10 I）', () => {
  const taro = makeChild({ id: 'c1', name: 'たろう' });
  /** この窓が開いたときから持っている記録（12/23 08:00 の 38.5℃） */
  const e1 = makeEntry({ id: 'e1', childId: 'c1', at: '2026-12-22T23:00:00.000Z', tempTenths: 385 });
  const NOT_JSON = 'これは JSON ではない{';

  /** 保存された記録を、開いたときからある e1 と、その後に足された記録（id を除く）に分ける */
  function storedSummary() {
    const data = storedData();
    return {
      children: data.children,
      kept: data.entries.filter((entry) => entry.id === 'e1'),
      added: data.entries
        .filter((entry) => entry.id !== 'e1')
        .map(({ childId, at, tempTenths }) => ({ childId, at, tempTenths })),
    };
  }

  it.each([
    { name: 'JSON でない文字列', unreadable: NOT_JSON },
    {
      name: '新しい版（schemaVersion 2）の中身',
      unreadable: JSON.stringify({ schemaVersion: 2, children: [], entries: [], newField: '新しい版の記録' }),
    },
  ])('保存先が$nameに変わっていても、1 件記録すると、その中身を別のキーに残してから、この窓の記録 + 1 件を保存する', async ({ unreadable }) => {
    seedStorage(makeData([taro], [e1]));
    const user = userEvent.setup();
    render(<App />);

    window.localStorage.setItem(STORAGE_KEY, unreadable);
    await pressDigits(user, '370');

    expect({ quarantined: quarantinedContents(), ...storedSummary() }).toEqual({
      quarantined: [unreadable],
      children: [taro],
      kept: [e1],
      added: [{ childId: 'c1', at: APP_NOW_ISO, tempTenths: 370 }],
    });
  });

  it('読めない中身を別のキーへ写せなかったら、保存せずに E6 の文を出す。保存先の中身も、この窓の記録も変わらない', async () => {
    seedStorage(makeData([taro], [e1]));
    const user = userEvent.setup();
    render(<App />);
    window.localStorage.setItem(STORAGE_KEY, NOT_JSON);
    const realSetItem = Storage.prototype.setItem;
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (key.startsWith(BROKEN_KEY_PREFIX)) {
          throw new DOMException('作り物: 容量がいっぱい', 'QuotaExceededError');
        }
        realSetItem.call(this, key, value);
      });

    await pressDigits(user, '370');
    setItem.mockRestore();

    expect(screen.getByRole('alert')).toHaveTextContent(E6_SAVE_FAILED);
    expect({
      stored: storedRaw(),
      quarantined: quarantinedContents(),
      lastRecord: screen.queryByTestId('last-record'),
    }).toEqual({ stored: NOT_JSON, quarantined: [], lastRecord: null });
    await user.click(tabButton('記録'));
    expect(recordRowTemps()).toEqual(['38.5']);
  });

  it('保存先が空になっていても、1 件記録すると、この窓が持っていた記録 + 1 件を保存する（空から作り直さない）', async () => {
    seedStorage(makeData([taro], [e1]));
    const user = userEvent.setup();
    render(<App />);

    window.localStorage.removeItem(STORAGE_KEY);
    await pressDigits(user, '370');

    expect({ quarantined: quarantinedContents(), ...storedSummary() }).toEqual({
      quarantined: [],
      children: [taro],
      kept: [e1],
      added: [{ childId: 'c1', at: APP_NOW_ISO, tempTenths: 370 }],
    });
  });
});

describe('App（同じ保存先を 2 つの窓で開いたとき §9-9 C）', () => {
  it('窓 A で 38.5、先に開いていた窓 B で 37.0 を記録すると、保存先に両方が残る', async () => {
    seedStorage();
    const user = userEvent.setup();
    const windowA = render(<App />);
    const windowB = render(<App />);

    await pressDigits(user, '385', windowA.container);
    const afterA = storedData().entries.map((entry) => entry.tempTenths);
    await pressDigits(user, '370', windowB.container);

    expect({
      afterA,
      afterB: storedData()
        .entries.map((entry) => entry.tempTenths)
        .sort(),
    }).toEqual({ afterA: [385], afterB: [370, 385] });
  });

  it.each([
    {
      name: 'ほかの窓が保存した知らせ（storage）が来た',
      notify: () => window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })),
    },
    { name: '画面が戻ってきた（pageshow）', notify: () => window.dispatchEvent(new Event('pageshow')) },
    {
      name: '画面が見える状態になった（visibilitychange）',
      notify: () => document.dispatchEvent(new Event('visibilitychange')),
    },
  ])('$name とき、保存先を読み直して、ほかの窓が足した記録を出す', async ({ notify }) => {
    const taro = makeChild({ id: 'c1', name: 'たろう' });
    seedStorage(makeData([taro]));
    const user = userEvent.setup();
    render(<App />);
    await user.click(tabButton('記録'));
    const rowsBefore = document.querySelectorAll('.record-row').length;

    // ほかの窓が、同じ保存先に 1 件足した
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(makeData([taro], [makeEntry({ id: 'other', childId: 'c1', tempTenths: 391 })])),
    );
    act(() => {
      notify();
    });

    expect({ rowsBefore, rowsAfter: recordRowTemps() }).toEqual({ rowsBefore: 0, rowsAfter: ['39.1'] });
  });

  it('窓 A で消した子どもに、窓 B から記録しようとすると、保存せずに EC の文を出し、読み直す', async () => {
    const taro = makeChild({ id: 'c1', name: 'たろう' });
    const hana = makeChild({ id: 'c2', name: 'はな' });
    seedStorage(makeData([taro, hana]));
    const user = userEvent.setup();
    const windowA = render(<App />);
    const windowB = render(<App />);
    await user.click(childTab('はな', windowB.container));

    // 窓 A の設定で「はな」を消す
    await user.click(tabButton('設定', windowA.container));
    const hanaRows = Array.from(windowA.container.querySelectorAll<HTMLElement>('li.child-row')).filter((row) =>
      (row.textContent ?? '').includes('はな'),
    );
    await user.click(within(hanaRows[0]).getByRole('button', { name: '消す' }));
    await user.click(within(screen.getByRole('dialog', { name: '確かめ' })).getByRole('button', { name: '消す' }));
    const afterDelete = storedData();

    // 窓 B は「はな」を選んだまま。記録しようとする
    await pressDigits(user, '385', windowB.container);

    expect(within(windowB.container).getByRole('alert')).toHaveTextContent(EC_CHANGED_ELSEWHERE);
    expect({
      childrenAfterDelete: afterDelete.children,
      stored: storedData(),
      hanaTabInB: within(windowB.container).queryByRole('button', { name: 'はな' }),
      lastRecordInB: within(windowB.container).queryByTestId('last-record'),
    }).toEqual({
      childrenAfterDelete: [taro],
      stored: makeData([taro]),
      hanaTabInB: null,
      lastRecordInB: null,
    });
  });
});
