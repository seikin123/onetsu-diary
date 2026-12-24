import { B1_LINE, B1_OTHER } from '../domain/messages';
import type { Environment } from '../platform/env';

interface InAppBrowserBannerProps {
  env: Environment;
}

/** B1。LINE などのアプリの中のブラウザで開かれたときだけ、いちばん上に出す帯 */
export function InAppBrowserBanner({ env }: InAppBrowserBannerProps) {
  if (env.inAppBrowser === null) {
    return null;
  }
  const canCopy = typeof navigator.clipboard?.writeText === 'function';
  const copyLink = () => {
    // 写せなくても何も出さない
    navigator.clipboard.writeText(location.href).catch(() => undefined);
  };
  return (
    <div className="banner no-print">
      <p className="banner-text">{env.inAppBrowser === 'line' ? B1_LINE : B1_OTHER}</p>
      {canCopy && (
        <button type="button" className="btn" onClick={copyLink}>
          リンクをコピー
        </button>
      )}
    </div>
  );
}
