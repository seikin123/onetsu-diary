import { inject } from '@vercel/analytics';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startAnalytics } from './analytics';

// 本物の inject は動かさない（テストの中で、計測のスクリプトを読みに行かせない）
vi.mock('@vercel/analytics', () => ({ inject: vi.fn() }));

/** head の中の script の数 */
function scriptCountInHead(): number {
  return document.head.querySelectorAll('script').length;
}

describe('startAnalytics（開いた人数と回数の計測）', () => {
  beforeEach(() => {
    vi.mocked(inject).mockClear();
  });

  it('公開のビルドのときは、inject を mode: production で 1 回だけ呼ぶ', () => {
    startAnalytics(true);

    expect(vi.mocked(inject).mock.calls).toEqual([[{ mode: 'production' }]]);
  });

  it('公開のビルドでないときは、inject を呼ばず、head に script を足さない', () => {
    const scriptsBefore = scriptCountInHead();

    startAnalytics(false);

    expect({
      injectCalls: vi.mocked(inject).mock.calls,
      addedScripts: scriptCountInHead() - scriptsBefore,
    }).toEqual({ injectCalls: [], addedScripts: 0 });
  });
});
