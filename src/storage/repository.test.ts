import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renameChild } from '../domain/children';
import { addEntry, createEntry } from '../domain/entry';
import { makeChild, makeData, makeEntry } from '../test/helpers/fixtures';
import { createFailingStorage, createMemoryStorage, storageError } from '../test/helpers/storage';
import { isOnboarded, load, quarantineBroken, save, setOnboarded } from './repository';

/** 契約書の定数の値（limits.ts と同じはずの値を、ここでは文字で持つ） */
const STORAGE_KEY = 'netsu-kiroku:v1';
const ONBOARDED_KEY = 'netsu-kiroku:onboarded';
const BROKEN_KEY_PREFIX = 'netsu-kiroku:broken:';

/** 「いま」。2026-12-24(木) 14:40（UTC では 05:40） */
const NOW = new Date(2026, 11, 24, 14, 40);
const BROKEN_KEY_AT_NOW = `${BROKEN_KEY_PREFIX}2026-12-24T05:40:00.000Z`;

const DATA = makeData(
  [makeChild({ id: 'c1', name: 'たろう' })],
  [makeEntry({ id: 'e1', childId: 'c1', tempTenths: 385, symptoms: ['cough'], memo: 'よく寝た' })],
);

const QUOTA_ERROR_NAMES = ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'];
const OTHER_ERRORS = [
  { name: 'SecurityError の DOMException', error: storageError('SecurityError') },
  { name: 'InvalidStateError の DOMException', error: storageError('InvalidStateError') },
  { name: 'ふつうの Error', error: new Error('作り物の例外') },
  { name: 'TypeError', error: new TypeError('作り物の例外') },
];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('load（保存してある記録を読む）', () => {
  it('キーが無ければ empty を返す', () => {
    expect(load(createMemoryStorage())).toEqual({ kind: 'empty' });
  });

  it('ほかのキーにだけ中身があっても empty を返す', () => {
    const storage = createMemoryStorage({
      'netsu-kiroku:v0': JSON.stringify(DATA),
      [ONBOARDED_KEY]: '1',
    });

    expect(load(storage)).toEqual({ kind: 'empty' });
  });

  it('正しい形の JSON が入っていれば、ok とそのデータを返す', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(DATA) });

    expect(load(storage)).toEqual({ kind: 'ok', data: DATA });
  });

  it('知らないプロパティが混ざっていても、落とした形で ok を返す', () => {
    const stored = JSON.stringify({ ...DATA, theme: 'dark' });
    const storage = createMemoryStorage({ [STORAGE_KEY]: stored });

    expect(load(storage)).toEqual({ kind: 'ok', data: DATA });
  });

  it.each([
    { name: 'JSON でない文字列', raw: 'これは JSON ではない{' },
    { name: '空文字（キーはあるが、JSON として読めない）', raw: '' },
    { name: '途中で切れた JSON', raw: '{"schemaVersion":1,"children":[' },
    { name: '形が違う JSON（別のオブジェクト）', raw: JSON.stringify({ foo: 1 }) },
    { name: '形が違う JSON（配列）', raw: '[]' },
    { name: '形が違う JSON（null）', raw: 'null' },
    { name: '子どもが 0 人の JSON', raw: JSON.stringify({ schemaVersion: 1, children: [], entries: [] }) },
    {
      name: '体温が範囲の外の記録を含む JSON',
      raw: JSON.stringify(makeData(DATA.children, [makeEntry({ tempTenths: 999 })])),
    },
    { name: '新しい版（schemaVersion 2）の JSON', raw: JSON.stringify({ ...DATA, schemaVersion: 2 }) },
  ])('$name が入っていれば、broken と保存されていた文字列を返す', ({ raw }) => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });

    expect(load(storage)).toEqual({ kind: 'broken', raw });
  });

  it('broken のときも、保存されていた中身を消さない', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: 'これは JSON ではない{' });

    load(storage);

    expect(storage.getItem(STORAGE_KEY)).toBe('これは JSON ではない{');
  });

  it.each([
    { name: 'SecurityError の DOMException', error: storageError('SecurityError') },
    { name: 'ふつうの Error', error: new Error('作り物の例外') },
  ])('getItem が$nameを投げたら unavailable を返す', ({ error }) => {
    const storage = createFailingStorage({
      failOn: ['getItem'],
      error,
      initial: { [STORAGE_KEY]: JSON.stringify(DATA) },
    });

    expect(load(storage)).toEqual({ kind: 'unavailable' });
  });

  it('storage を省くと window.localStorage から読む（中身があるとき）', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA));

    expect(load()).toEqual({ kind: 'ok', data: DATA });
  });

  it('storage を省くと window.localStorage から読む（空のとき）', () => {
    expect(load()).toEqual({ kind: 'empty' });
  });
});

describe('save（記録を保存する）', () => {
  it('成功すると ok を返す', () => {
    expect(save(DATA, createMemoryStorage())).toEqual({ ok: true, value: undefined });
  });

  it('STORAGE_KEY に、JSON.stringify(data) そのままの文字列を入れる', () => {
    const storage = createMemoryStorage();

    save(DATA, storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(DATA));
  });

  it('前に保存してあった中身を、新しい中身で置き換える', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(DATA) });
    const next = makeData(DATA.children, [...DATA.entries, makeEntry({ id: 'e2', tempTenths: 372 })]);

    save(next, storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(next));
  });

  it('保存したデータは、load で同じ中身として読める', () => {
    const storage = createMemoryStorage();

    save(DATA, storage);

    expect(load(storage)).toEqual({ kind: 'ok', data: DATA });
  });

  it.each(QUOTA_ERROR_NAMES)('setItem が name「%s」の例外を投げたら quotaExceeded を返す', (name) => {
    const storage = createFailingStorage({ failOn: ['setItem'], error: storageError(name) });

    expect(save(DATA, storage)).toEqual({ ok: false, error: 'quotaExceeded' });
  });

  it.each(OTHER_ERRORS)('setItem が$nameを投げたら unavailable を返す', ({ error }) => {
    const storage = createFailingStorage({ failOn: ['setItem'], error });

    expect(save(DATA, storage)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('保存に失敗しても、前に保存してあった中身は変わらない', () => {
    const before = JSON.stringify(DATA);
    const storage = createFailingStorage({
      failOn: ['setItem'],
      error: storageError('QuotaExceededError'),
      initial: { [STORAGE_KEY]: before },
    });

    save(makeData(DATA.children, []), storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(before);
  });

  it('storage を省くと window.localStorage に保存する', () => {
    save(DATA);

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(DATA));
  });
});

describe('save と load（§9-9 H: アプリが作った値は、必ず読み直せる）', () => {
  it('タブ入りの呼び名とメモを renameChild と createEntry で作って保存すると、load は ok で、タブは半角スペースになっている', () => {
    const storage = createMemoryStorage();
    const renamed = renameChild(makeData([makeChild({ id: 'c1', name: '' })]), 'c1', 'たろ\tう');
    const created = createEntry(
      {
        childId: 'c1',
        at: new Date(2026, 11, 24, 14, 32),
        tempTenths: 385,
        antipyretic: null,
        symptoms: [],
        memo: '朝ごはん\tを\u0001半分食べた',
      },
      NOW,
      () => 'e1',
    );
    if (!renamed.ok || !created.ok) {
      throw new Error('呼び名か記録を作れませんでした');
    }

    save(addEntry(renamed.value, created.value), storage);

    expect(load(storage)).toEqual({
      kind: 'ok',
      data: makeData(
        [makeChild({ id: 'c1', name: 'たろ う' })],
        [makeEntry({ id: 'e1', childId: 'c1', tempTenths: 385, memo: '朝ごはん を 半分食べた' })],
      ),
    });
  });
});

describe('quarantineBroken（壊れた中身をよけてから消す）', () => {
  const RAW = 'これは JSON ではない{';

  it('成功すると ok を返す', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: RAW });

    expect(quarantineBroken(RAW, NOW, storage)).toEqual({ ok: true, value: undefined });
  });

  it('壊れた中身を「netsu-kiroku:broken:」+ now の ISO 文字列のキーへ写す', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: RAW });

    quarantineBroken(RAW, NOW, storage);

    expect(storage.getItem(BROKEN_KEY_AT_NOW)).toBe(RAW);
  });

  it('写した後で、STORAGE_KEY を消す', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: RAW });

    quarantineBroken(RAW, NOW, storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(null);
  });

  it('よけた後に load すると empty になる', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: RAW });

    quarantineBroken(RAW, NOW, storage);

    expect(load(storage)).toEqual({ kind: 'empty' });
  });

  it.each(QUOTA_ERROR_NAMES)('写すときに name「%s」の例外が出たら quotaExceeded を返す', (name) => {
    const storage = createFailingStorage({
      failOn: ['setItem'],
      error: storageError(name),
      initial: { [STORAGE_KEY]: RAW },
    });

    expect(quarantineBroken(RAW, NOW, storage)).toEqual({ ok: false, error: 'quotaExceeded' });
  });

  it.each(OTHER_ERRORS)('写すときに$nameが出たら unavailable を返す', ({ error }) => {
    const storage = createFailingStorage({
      failOn: ['setItem'],
      error,
      initial: { [STORAGE_KEY]: RAW },
    });

    expect(quarantineBroken(RAW, NOW, storage)).toEqual({ ok: false, error: 'unavailable' });
  });

  it.each([
    { name: 'QuotaExceededError', error: storageError('QuotaExceededError') },
    { name: 'SecurityError', error: storageError('SecurityError') },
  ])('写せなかったとき（$name）は、STORAGE_KEY の中身を消さない', ({ error }) => {
    const storage = createFailingStorage({
      failOn: ['setItem'],
      error,
      initial: { [STORAGE_KEY]: RAW },
    });

    quarantineBroken(RAW, NOW, storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(RAW);
  });

  it('storage を省くと window.localStorage の中でよける', () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);

    quarantineBroken(RAW, NOW);

    expect({
      broken: window.localStorage.getItem(BROKEN_KEY_AT_NOW),
      current: window.localStorage.getItem(STORAGE_KEY),
    }).toEqual({ broken: RAW, current: null });
  });
});

describe('isOnboarded（はじめての案内を済ませたか）', () => {
  it('キーが無ければ false を返す', () => {
    expect(isOnboarded(createMemoryStorage())).toBe(false);
  });

  it('記録だけがあって ONBOARDED_KEY が無ければ false を返す', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(DATA) });

    expect(isOnboarded(storage)).toBe(false);
  });

  it.each([
    { name: '「1」', value: '1' },
    { name: '「0」', value: '0' },
    { name: '「false」', value: 'false' },
    { name: '空文字', value: '' },
  ])('キーがあれば、値が$nameでも true を返す', ({ value }) => {
    const storage = createMemoryStorage({ [ONBOARDED_KEY]: value });

    expect(isOnboarded(storage)).toBe(true);
  });

  it('getItem が例外を投げたら false を返す', () => {
    const storage = createFailingStorage({
      failOn: ['getItem'],
      error: storageError('SecurityError'),
      initial: { [ONBOARDED_KEY]: '1' },
    });

    expect(isOnboarded(storage)).toBe(false);
  });

  it('storage を省くと window.localStorage を見る', () => {
    window.localStorage.setItem(ONBOARDED_KEY, '1');

    expect(isOnboarded()).toBe(true);
  });
});

describe('setOnboarded（はじめての案内を済ませた印を付ける）', () => {
  it('ONBOARDED_KEY に「1」を入れる', () => {
    const storage = createMemoryStorage();

    setOnboarded(storage);

    expect(storage.getItem(ONBOARDED_KEY)).toBe('1');
  });

  it('印を付けた後は、isOnboarded が true を返す', () => {
    const storage = createMemoryStorage();

    setOnboarded(storage);

    expect(isOnboarded(storage)).toBe(true);
  });

  it('保存してある記録には触らない', () => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(DATA) });

    setOnboarded(storage);

    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(DATA));
  });

  it.each([
    { name: 'QuotaExceededError', error: storageError('QuotaExceededError') },
    { name: 'SecurityError', error: storageError('SecurityError') },
  ])('setItem が $name を投げても、例外を外へ出さない', ({ error }) => {
    const storage = createFailingStorage({ failOn: ['setItem'], error });

    expect(() => setOnboarded(storage)).not.toThrow();
  });

  it('storage を省くと window.localStorage に印を付ける', () => {
    setOnboarded();

    expect(window.localStorage.getItem(ONBOARDED_KEY)).toBe('1');
  });
});
