export interface Environment {
  inAppBrowser: 'line' | 'other' | null;
  standalone: boolean;
  canShareFiles: boolean;
  platform: 'ios' | 'android' | 'other';
}

export interface NavigatorLike {
  userAgent: string;
  standalone?: boolean;
  canShare?: (data?: { files?: File[] }) => boolean;
}

/** LINE 以外の、アプリの中のブラウザを見分ける UA の印 */
const OTHER_IN_APP_MARKS = ['FBAN', 'FBAV', 'Instagram', 'MicroMessenger'];
const IOS_MARKS = ['iPhone', 'iPad', 'iPod'];

function detectInAppBrowser(userAgent: string): Environment['inAppBrowser'] {
  if (userAgent.includes('Line/')) return 'line';
  if (OTHER_IN_APP_MARKS.some((mark) => userAgent.includes(mark))) return 'other';
  return null;
}

function detectPlatform(userAgent: string): Environment['platform'] {
  if (IOS_MARKS.some((mark) => userAgent.includes(mark))) return 'ios';
  if (userAgent.includes('Android')) return 'android';
  return 'other';
}

/** PNG のファイルを共有できる端末か。canShare が無い、false を返す、例外を出すときは false */
function detectCanShareFiles(nav: NavigatorLike): boolean {
  if (typeof nav.canShare !== 'function') return false;
  try {
    const probe = new File(['x'], 'probe.png', { type: 'image/png' });
    // canShare は navigator のメソッドなので、取り出さずに nav から呼ぶ
    return nav.canShare({ files: [probe] }) === true;
  } catch {
    return false;
  }
}

/**
 * 端末とブラウザを見分ける。
 * displayModeStandalone は matchMedia('(display-mode: standalone)').matches の結果。
 */
export function detectEnvironment(nav: NavigatorLike, displayModeStandalone: boolean): Environment {
  return {
    inAppBrowser: detectInAppBrowser(nav.userAgent),
    standalone: nav.standalone === true || displayModeStandalone,
    canShareFiles: detectCanShareFiles(nav),
    platform: detectPlatform(nav.userAgent),
  };
}

/** ブラウザの実物から Environment を作る薄い関数（テスト対象外） */
export function currentEnvironment(): Environment {
  const displayModeStandalone =
    typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)').matches : false;
  return detectEnvironment(window.navigator, displayModeStandalone);
}
