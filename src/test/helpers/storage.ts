/** 例外を投げさせる Storage の操作 */
export type StorageMethod = 'getItem' | 'setItem' | 'removeItem';

/** Map で作る Storage の作り物。initial は最初から入れておく中身 */
export function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => {
      map.clear();
    },
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

/** ブラウザが投げるのと同じ形（DOMException）の例外を作る。name で種類を決める */
export function storageError(name: string): Error {
  return new DOMException('作り物の Storage が投げた例外', name);
}

/**
 * 指定した操作だけが例外を投げる Storage の作り物。ほかの操作は Map のとおりに動く。
 * 例外を投げた操作は、中身を変えない。
 */
export function createFailingStorage(options: {
  failOn: StorageMethod[];
  error: Error;
  initial?: Record<string, string>;
}): Storage {
  const inner = createMemoryStorage(options.initial);
  const failIf = (method: StorageMethod): void => {
    if (options.failOn.includes(method)) {
      throw options.error;
    }
  };
  return {
    get length() {
      return inner.length;
    },
    clear: () => {
      inner.clear();
    },
    getItem: (key: string) => {
      failIf('getItem');
      return inner.getItem(key);
    },
    key: (index: number) => inner.key(index),
    removeItem: (key: string) => {
      failIf('removeItem');
      inner.removeItem(key);
    },
    setItem: (key: string, value: string) => {
      failIf('setItem');
      inner.setItem(key, value);
    },
  };
}
