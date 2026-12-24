import { useState } from 'react';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '../../domain/datetime';
import { E2_FUTURE_TIME } from '../../domain/messages';
import { BottomSheet } from '../../ui/BottomSheet';

interface TimeSheetProps {
  /** 開いたときに欄へ入れておく時刻 */
  initial: Date;
  /** 「いま」。欄の max に入れる */
  now: Date;
  /** 「決める」で、選んだ時刻を渡す */
  onDecide: (at: Date) => void;
  /** 「いまに戻す」 */
  onReset: () => void;
  onClose: () => void;
}

/** M1 時刻を変える。端末の標準の選び方を使う。これから先の時刻は E2 */
export function TimeSheet({ initial, now, onDecide, onReset, onClose }: TimeSheetProps) {
  const [initialValue] = useState(() => toDatetimeLocalValue(initial));
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const chosen = fromDatetimeLocalValue(value);

  const decide = () => {
    if (chosen === null) {
      return;
    }
    if (value === initialValue) {
      // 欄を変えていなければ、時刻を変えたことにしない（「いま」は「いま」のまま）
      onClose();
      return;
    }
    if (chosen.getTime() > Date.now()) {
      setError(E2_FUTURE_TIME);
      return;
    }
    onDecide(chosen);
  };

  return (
    <BottomSheet label="時刻を変える" onClose={onClose} error={error} onClearError={() => setError(null)}>
      <div className="field">
        <span className="field-label">日付と時刻を選ぶ</span>
        <input
          type="datetime-local"
          className="input"
          aria-label="時刻"
          value={value}
          max={toDatetimeLocalValue(now)}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      <div className="bottom-sheet-actions">
        <button type="button" className="btn btn-quiet" onClick={onReset}>
          いまに戻す
        </button>
        <button type="button" className="btn btn-primary" disabled={chosen === null} onClick={decide}>
          決める
        </button>
      </div>
    </BottomSheet>
  );
}
