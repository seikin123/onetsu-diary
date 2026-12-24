import { afterEach, describe, expect, it, vi } from 'vitest';
import { UUID_V4_PATTERN } from '../test/helpers/fixtures';

/**
 * id.ts を読み込み直して newId を取り出す。
 * 作り物の crypto を入れた後で呼ぶ（読み込んだ時点で crypto を見る作りでも確かめられるようにするため）。
 */
async function loadNewId(): Promise<() => string> {
  vi.resetModules();
  const loaded = await import('./id');
  return loaded.newId;
}

/** 渡された配列のすべてのバイトを、決まった値で埋める getRandomValues の作り物 */
function fillBytesWith(byte: number) {
  return <T extends ArrayBufferView>(array: T): T => {
    new Uint8Array(array.buffer, array.byteOffset, array.byteLength).fill(byte);
    return array;
  };
}

/** 本物の乱数を返す getRandomValues（randomUUID を持たない crypto の作り物に入れる） */
function realGetRandomValues() {
  const realCrypto = globalThis.crypto;
  return <T extends ArrayBufferView<ArrayBuffer>>(array: T): T => realCrypto.getRandomValues(array);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('newId', () => {
  it('UUID v4 の形の文字列を返す', async () => {
    const newId = await loadNewId();

    expect(newId()).toMatch(UUID_V4_PATTERN);
  });

  it('100 回呼ぶと、100 個すべてが違う値になる', async () => {
    const newId = await loadNewId();

    const ids = Array.from({ length: 100 }, () => newId());

    expect(new Set(ids).size).toBe(100);
  });

  it('crypto.randomUUID が関数なら、その戻り値をそのまま返す', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: () => '11111111-2222-4333-8444-555555555555',
      getRandomValues: fillBytesWith(0x00),
    });
    const newId = await loadNewId();

    expect(newId()).toBe('11111111-2222-4333-8444-555555555555');
  });

  it('crypto.randomUUID が無いときも、UUID v4 の形の文字列を返す', async () => {
    vi.stubGlobal('crypto', { getRandomValues: realGetRandomValues() });
    const newId = await loadNewId();

    expect(newId()).toMatch(UUID_V4_PATTERN);
  });

  it('crypto.randomUUID が無いときも、100 回呼ぶと 100 個すべてが違う値になる', async () => {
    vi.stubGlobal('crypto', { getRandomValues: realGetRandomValues() });
    const newId = await loadNewId();

    const ids = Array.from({ length: 100 }, () => newId());

    expect(new Set(ids).size).toBe(100);
  });

  it.each([
    { name: 'すべて 0x00', byte: 0x00 },
    { name: 'すべて 0xff', byte: 0xff },
    { name: 'すべて 0x5a', byte: 0x5a },
  ])(
    'crypto.randomUUID が無く、乱数が$nameでも、版 4 とバリアントの桁が正しい形になる',
    async ({ byte }) => {
      vi.stubGlobal('crypto', { getRandomValues: fillBytesWith(byte) });
      const newId = await loadNewId();

      expect(newId()).toMatch(UUID_V4_PATTERN);
    },
  );
});
