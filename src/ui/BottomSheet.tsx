import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';

interface BottomSheetProps {
  /** 窓の名前。aria-label と、見出しに使う */
  label: string;
  /** 見出しを出さない（確かめの窓など） */
  hideTitle?: boolean;
  /** 画面の真ん中に出す（確かめの窓など）。既定は下から出る */
  centered?: boolean;
  /** Escape を押したとき、外側を押したときに呼ぶ。渡さなければ、閉じられない窓になる */
  onClose?: () => void;
  /** 窓の中に出す誤りの文 */
  error?: string | null;
  /** 窓の中のボタンを押したとき、欄に入力したときに呼ぶ（誤りの文を消すため） */
  onClearError?: () => void;
  children: ReactNode;
}

/**
 * 小窓（M1〜M4）と確かめの窓の枠。元の画面の上に重ねて出す。
 * 開いたら窓そのものに焦点を移す（欄に移すと、開いた途端にキーボードや日時の選び方が出るため）。
 * 中の部品が autoFocus で焦点を取っていれば（確かめの窓の「やめる」）、そのままにする。
 * Escape と、外側（暗い所）を押すことで閉じる。
 */
export function BottomSheet({ label, hideTitle = false, centered = false, onClose, error = null, onClearError, children }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  /** いまの 1 回の押しで、押し始めと押し終わりが外側（暗い所）だったか */
  const pressRef = useRef({ startedOutside: false, endedOutside: false });

  useEffect(() => {
    const panel = panelRef.current;
    if (panel !== null && !panel.contains(document.activeElement)) {
      panel.focus();
    }
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // 日本語の変換を Escape でやめたときは、窓を閉じない
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.stopPropagation();
      onClose?.();
    }
  };

  const handleOverlayMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    pressRef.current = { startedOutside: event.target === event.currentTarget, endedOutside: false };
  };

  const handleOverlayMouseUp = (event: MouseEvent<HTMLDivElement>) => {
    pressRef.current.endedOutside = event.target === event.currentTarget;
  };

  /**
   * 押し始めと押し終わりの両方が外側のときだけ閉じる（欄の中から外へ、外から中へなぞった操作では閉じない）。
   * なぞった操作でも、ブラウザは click を共通の親（外側）へ送るので、click の届き先だけでは見分けられない。
   */
  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    const { startedOutside, endedOutside } = pressRef.current;
    pressRef.current = { startedOutside: false, endedOutside: false };
    if (startedOutside && endedOutside && event.target === event.currentTarget) {
      onClose?.();
    }
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button') !== null) {
      onClearError?.();
    }
  };

  return (
    <div
      className={centered ? 'overlay overlay-center' : 'overlay'}
      onMouseDown={handleOverlayMouseDown}
      onMouseUp={handleOverlayMouseUp}
      onClick={handleOverlayClick}
    >
      <div
        ref={panelRef}
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        onClickCapture={handleClickCapture}
        onInputCapture={onClearError}
      >
        {!hideTitle && <h2 className="bottom-sheet-title">{label}</h2>}
        {error !== null && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
