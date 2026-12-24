import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { I3_NO_RECORDS } from '../domain/messages';
import type { Environment } from '../platform/env';
import { isoAt, makeEntry } from '../test/helpers/fixtures';
import { SheetScreen } from './SheetScreen';

/** パソコンのブラウザ（共有は使えない） */
const ENV: Environment = { inAppBrowser: null, standalone: false, canShareFiles: false, platform: 'other' };

describe('1 枚の画面（印刷と保存のボタン F4-07）', () => {
  it('記録が無いときは、I3 の文が出て、「印刷する」と「画像で保存・共有」を押せない', () => {
    render(<SheetScreen childName="たろう" entries={[]} env={ENV} />);

    expect(screen.getByText(I3_NO_RECORDS)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '印刷する' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '画像で保存・共有' })).toBeDisabled();
  });

  it('記録があるときは、I3 の文は出ず、「印刷する」と「画像で保存・共有」を押せる', () => {
    const entries = [makeEntry({ id: 'e1', at: isoAt(2026, 11, 24, 14, 32), tempTenths: 385 })];

    render(<SheetScreen childName="たろう" entries={entries} env={ENV} />);

    expect(screen.queryByText(I3_NO_RECORDS)).toBe(null);
    expect(screen.getByRole('button', { name: '印刷する' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '画像で保存・共有' })).toBeEnabled();
  });
});
