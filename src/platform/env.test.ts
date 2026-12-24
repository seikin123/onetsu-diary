import { describe, expect, it } from 'vitest';
import { detectEnvironment } from './env';
import type { NavigatorLike } from './env';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipadSafari:
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipodSafari:
    'Mozilla/5.0 (iPod touch; CPU OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  lineIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0',
  lineAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Line/14.19.1/IAB',
  instagramIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.26.90 (iPhone15,2; iOS 18_1; ja_JP; ja; scale=3.00; 1179x2556; 650000000)',
  instagramAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 350.0.0.26.90 Android',
  facebookIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.30.106;FBBV/650000000;FBDV/iPhone15,2]',
  wechatAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.50.2701(0x28003200)',
};

/** UA だけを持つ navigator の作り物 */
function navOf(userAgent: string, rest: Omit<NavigatorLike, 'userAgent'> = {}): NavigatorLike {
  return { userAgent, ...rest };
}

/** PNG の File 1 つを渡されたときだけ true を返す canShare の作り物 */
function canShareOnlyOnePng(data?: { files?: File[] }): boolean {
  const files = data?.files ?? [];
  return files.length === 1 && files[0] instanceof File && files[0].type === 'image/png';
}

describe('detectEnvironment（端末ごとの全体の結果）', () => {
  it.each([
    {
      name: 'LINE の中のブラウザ（iPhone）',
      userAgent: UA.lineIphone,
      expected: { inAppBrowser: 'line', standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'LINE の中のブラウザ（Android）',
      userAgent: UA.lineAndroid,
      expected: { inAppBrowser: 'line', standalone: false, canShareFiles: false, platform: 'android' },
    },
    {
      name: 'Instagram の中のブラウザ（iPhone）',
      userAgent: UA.instagramIphone,
      expected: { inAppBrowser: 'other', standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'Instagram の中のブラウザ（Android）',
      userAgent: UA.instagramAndroid,
      expected: { inAppBrowser: 'other', standalone: false, canShareFiles: false, platform: 'android' },
    },
    {
      name: 'Facebook の中のブラウザ（iPhone）',
      userAgent: UA.facebookIphone,
      expected: { inAppBrowser: 'other', standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'WeChat の中のブラウザ（Android）',
      userAgent: UA.wechatAndroid,
      expected: { inAppBrowser: 'other', standalone: false, canShareFiles: false, platform: 'android' },
    },
    {
      name: 'iPhone の Safari',
      userAgent: UA.iphoneSafari,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'iPad の Safari',
      userAgent: UA.ipadSafari,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'iPod の Safari',
      userAgent: UA.ipodSafari,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'ios' },
    },
    {
      name: 'Android の Chrome',
      userAgent: UA.androidChrome,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'android' },
    },
    {
      name: 'パソコン（Windows）の Chrome',
      userAgent: UA.windowsChrome,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'other' },
    },
    {
      name: 'パソコン（Mac）の Safari',
      userAgent: UA.macSafari,
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'other' },
    },
    {
      name: '空の UA',
      userAgent: '',
      expected: { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'other' },
    },
  ])('$name の UA を渡すと、決まりどおりの結果を返す', ({ userAgent, expected }) => {
    expect(detectEnvironment(navOf(userAgent), false)).toEqual(expected);
  });

  it('iPhone の Safari で、ホーム画面に置いた版・共有が使える場合は、すべて true 側になる', () => {
    const nav = navOf(UA.iphoneSafari, { standalone: true, canShare: canShareOnlyOnePng });

    expect(detectEnvironment(nav, false)).toEqual({
      inAppBrowser: null,
      standalone: true,
      canShareFiles: true,
      platform: 'ios',
    });
  });
});

describe('detectEnvironment（inAppBrowser）', () => {
  it.each([
    { keyword: 'FBAN', userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/FBIOS]' },
    { keyword: 'FBAV', userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148 [FBAV/480.0.0.30.106]' },
    { keyword: 'Instagram', userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 350.0' },
    { keyword: 'MicroMessenger', userAgent: 'Mozilla/5.0 (Linux; Android 14) MicroMessenger/8.0.50' },
  ])('UA に「$keyword」だけがあれば other になる', ({ userAgent }) => {
    expect(detectEnvironment(navOf(userAgent), false).inAppBrowser).toBe('other');
  });

  it('UA に「Line/」と「Instagram」の両方があれば、line を優先する', () => {
    const userAgent = 'Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 350.0 Line/14.19.0';

    expect(detectEnvironment(navOf(userAgent), false).inAppBrowser).toBe('line');
  });

  it('UA に「Line」があっても、後ろに「/」が無ければ line にしない', () => {
    const userAgent = 'Mozilla/5.0 (Linux; Android 14; Line Phone) Chrome/126.0.0.0 Mobile Safari/537.36';

    expect(detectEnvironment(navOf(userAgent), false).inAppBrowser).toBe(null);
  });
});

describe('detectEnvironment（standalone）', () => {
  it.each([
    { name: 'nav.standalone が true、display-mode が false', standalone: true, displayMode: false, expected: true },
    { name: 'nav.standalone が無く、display-mode が true', standalone: undefined, displayMode: true, expected: true },
    { name: 'nav.standalone が false、display-mode が true', standalone: false, displayMode: true, expected: true },
    { name: 'nav.standalone が true、display-mode が true', standalone: true, displayMode: true, expected: true },
    { name: 'nav.standalone が無く、display-mode が false', standalone: undefined, displayMode: false, expected: false },
    { name: 'nav.standalone が false、display-mode が false', standalone: false, displayMode: false, expected: false },
  ])('$name なら $expected になる', ({ standalone, displayMode, expected }) => {
    const nav = navOf(UA.iphoneSafari, standalone === undefined ? {} : { standalone });

    expect(detectEnvironment(nav, displayMode).standalone).toBe(expected);
  });
});

describe('detectEnvironment（canShareFiles）', () => {
  it('canShare が無ければ false になる', () => {
    expect(detectEnvironment(navOf(UA.androidChrome), false).canShareFiles).toBe(false);
  });

  it('canShare が false を返せば false になる', () => {
    const nav = navOf(UA.androidChrome, { canShare: () => false });

    expect(detectEnvironment(nav, false).canShareFiles).toBe(false);
  });

  it('canShare が true を返せば true になる', () => {
    const nav = navOf(UA.androidChrome, { canShare: () => true });

    expect(detectEnvironment(nav, false).canShareFiles).toBe(true);
  });

  it('canShare が例外を投げれば false になる', () => {
    const nav = navOf(UA.androidChrome, {
      canShare: () => {
        throw new TypeError('作り物の例外');
      },
    });

    expect(detectEnvironment(nav, false).canShareFiles).toBe(false);
  });

  it('PNG の File 1 つを渡されたときだけ true を返す canShare なら、true になる', () => {
    const nav = navOf(UA.androidChrome, { canShare: canShareOnlyOnePng });

    expect(detectEnvironment(nav, false).canShareFiles).toBe(true);
  });

  it('canShare には、PNG の File 1 つだけを入れた files を渡す', () => {
    const received: Array<{ count: number; isFile: boolean; type: string }> = [];
    const nav = navOf(UA.androidChrome, {
      canShare: (data) => {
        const files = data?.files ?? [];
        received.push({
          count: files.length,
          isFile: files[0] instanceof File,
          type: files[0]?.type ?? '（ファイルなし）',
        });
        return true;
      },
    });

    detectEnvironment(nav, false);

    expect(received[0]).toEqual({ count: 1, isFile: true, type: 'image/png' });
  });
});
