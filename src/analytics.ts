import { inject } from '@vercel/analytics';

/**
 * 開いた人数と回数の計測（公開先 Vercel の Web Analytics）を始める。
 * 公開のビルドのときだけ動かす。開発中とテストでは、何も読み込まず、何も送らない。
 * 入れた記録（体温・症状・メモ・子どもの名前）と localStorage の中身は、計測に渡さない。
 *
 * mode は必ず 'production' にする。開発モードと判定されると、よそのホスト
 * （va.vercel-scripts.com）からスクリプトを読むため。'production' のときに読むのは、
 * 同じ住所の中の /_vercel/insights/script.js だけ。
 */
export function startAnalytics(isProductionBuild: boolean): void {
  if (!isProductionBuild) return;
  inject({ mode: 'production' });
}
