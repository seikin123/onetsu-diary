import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatFileDate } from '../domain/datetime';
import { I3_NO_RECORDS, S4_IOS_PRINT_HINT } from '../domain/messages';
import { entriesInPeriod, resolveSheetPeriod } from '../domain/period';
import type { Entry } from '../domain/types';
import type { Environment } from '../platform/env';
import { shareOrDownloadBlob } from '../platform/files';
import { buildSheetModel } from '../sheet/model';
import '../sheet/sheet.css';
import { SheetSvg } from '../sheet/SheetSvg';
import { svgToPngBlob } from '../sheet/toPng';

/** 画像の幅（px）。A4 を 150dpi で刷る大きさ */
const PNG_WIDTH_PX = 1240;
const IMAGE_FAILED = '画像を作れませんでした。';
const PAPER_HINT = '紙は A4、縦置き';

/**
 * S4 1 枚。選んだ子の記録（entriesOfChild の結果）を A4 1 枚にまとめ、印刷するか、画像にして共有する。
 * 期間は、最後の記録の日までの最大 7 日（選べない）。
 */
export function SheetScreen(props: { childName: string; entries: Entry[]; env: Environment }) {
  const { childName, entries, env } = props;
  // 1 枚に出す「作った日時」。開いたときと、ボタンを押したときに更新する
  const [createdAt, setCreatedAt] = useState(() => new Date());
  const [isMakingImage, setIsMakingImage] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const period = resolveSheetPeriod(entries);
  const model =
    period === null ? null : buildSheetModel(childName, entriesInPeriod(entries, period), period, createdAt);
  const hasNoRecords = model === null;

  /** 「作った日時」をいまにして、画面の 1 枚に反映し終えてから返す（印刷や画像に古い時刻が出ないように） */
  function refreshCreatedAt(): Date {
    const now = new Date();
    flushSync(() => {
      setCreatedAt(now);
      setErrorText(null);
    });
    return now;
  }

  function handlePrint() {
    refreshCreatedAt();
    window.print();
  }

  async function handleSaveImage() {
    const now = refreshCreatedAt();
    const svg = svgRef.current;
    if (svg === null) return;
    setIsMakingImage(true);
    try {
      const blob = await svgToPngBlob(svg, PNG_WIDTH_PX);
      await shareOrDownloadBlob(blob, `netsu-kiroku-${formatFileDate(now)}.png`, env);
    } catch {
      setErrorText(IMAGE_FAILED);
    } finally {
      setIsMakingImage(false);
    }
  }

  return (
    <div className="screen sheet-screen">
      {model === null ? (
        <p className="empty no-print">{I3_NO_RECORDS}</p>
      ) : (
        <>
          <p className="sheet-period no-print">
            {model.dayLabels.length === 1
              ? model.dayLabels[0]
              : `${model.dayLabels[0]}〜${model.dayLabels[model.dayLabels.length - 1]}`}
            <small>{`${model.period.days} 日分`}</small>
          </p>
          <div className="sheet-preview">
            <SheetSvg ref={svgRef} model={model} />
          </div>
        </>
      )}
      <div className="sheet-actions no-print">
        <button type="button" className="btn btn-primary" disabled={hasNoRecords} onClick={handlePrint}>
          印刷する
        </button>
        {env.standalone && env.platform === 'ios' && <p className="sheet-hint">{S4_IOS_PRINT_HINT}</p>}
        <button
          type="button"
          className="btn"
          disabled={hasNoRecords || isMakingImage}
          onClick={() => void handleSaveImage()}
        >
          画像で保存・共有
        </button>
        {errorText !== null && (
          <p className="sheet-error" role="alert">
            {errorText}
          </p>
        )}
        <p className="sheet-hint">{PAPER_HINT}</p>
      </div>
    </div>
  );
}
