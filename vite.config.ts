import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // どの置き場所（サブフォルダ）に置いても動くように、相対パスで出力する
  base: './',
  plugins: [react()],
  build: {
    // modulepreload の補い（中で fetch を使う）を入れない。アプリ自身のコードは通信しないと言えるよう、出来上がりに fetch( を残さない（公開のビルドで読み込む計測のスクリプトは別。src/analytics.ts）
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    // describe / it / expect は 'vitest' から import して使う
    globals: false,
  },
});
