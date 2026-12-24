import { useState } from 'react';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '../../domain/datetime';
import type { EntryDraft } from '../../domain/entry';
import { MEMO_MAX } from '../../domain/limits';
import { ANTIPYRETIC_LABELS, c1DeleteEntry, E1_TEMP_RANGE } from '../../domain/messages';
import { formatTemperature, parseTemperatureText } from '../../domain/temperature';
import type { AntipyreticRoute, Entry, SymptomTag } from '../../domain/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { ConfirmDelete } from '../../ui/ConfirmDialog';
import { clipText, LimitedTextInput } from '../../ui/LimitedTextInput';
import { SymptomChips } from '../../ui/SymptomChips';

const ANTIPYRETIC_CHOICES: { value: AntipyreticRoute | null; label: string }[] = [
  { value: null, label: 'なし' },
  { value: 'oral', label: ANTIPYRETIC_LABELS.oral },
  { value: 'suppository', label: ANTIPYRETIC_LABELS.suppository },
];

interface EditEntrySheetProps {
  entry: Entry;
  /** 「いま」。時刻の欄の max に入れる */
  now: Date;
  /** 「保存する」。失敗したら窓の中に出す文、成功なら null を返す */
  onSave: (draft: EntryDraft) => string | null;
  /** 確かめた後の「消す」。失敗したら窓の中に出す文、成功なら null を返す */
  onDelete: () => string | null;
  onClose: () => void;
}

/** M4 記録を直す。時刻、体温、解熱剤、症状、メモのどれも直せる。消すときは C1 で確かめる */
export function EditEntrySheet({ entry, now, onSave, onDelete, onClose }: EditEntrySheetProps) {
  const [initialTimeValue] = useState(() => toDatetimeLocalValue(new Date(entry.at)));
  const [timeValue, setTimeValue] = useState(initialTimeValue);
  const [tempText, setTempText] = useState(() => (entry.tempTenths === null ? '' : formatTemperature(entry.tempTenths)));
  const [antipyretic, setAntipyretic] = useState<AntipyreticRoute | null>(entry.antipyretic);
  const [symptoms, setSymptoms] = useState<SymptomTag[]>(entry.symptoms);
  const [memo, setMemo] = useState(entry.memo);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // 欄を変えていなければ、元の時刻（秒つき）をそのまま使う。分までの欄で秒が落ちて、並びが入れ替わるのを防ぐ
  const at = timeValue === initialTimeValue ? new Date(entry.at) : fromDatetimeLocalValue(timeValue);
  const isEmpty = tempText.trim() === '' && antipyretic === null && symptoms.length === 0 && memo.trim() === '';

  const save = () => {
    if (at === null) {
      return;
    }
    const temp = parseTemperatureText(tempText);
    if (!temp.ok) {
      setError(E1_TEMP_RANGE);
      return;
    }
    setError(onSave({ childId: entry.childId, at, tempTenths: temp.value, antipyretic, symptoms, memo: clipText(memo, MEMO_MAX) }));
  };

  const confirmDelete = () => {
    setConfirming(false);
    setError(onDelete());
  };

  return (
    <>
      <BottomSheet label="記録を直す" onClose={onClose} error={error} onClearError={() => setError(null)}>
        <div className="field">
          <span className="field-label">時刻</span>
          <input
            type="datetime-local"
            className="input"
            aria-label="時刻"
            value={timeValue}
            max={toDatetimeLocalValue(now)}
            onChange={(event) => setTimeValue(event.target.value)}
          />
        </div>
        <div className="field">
          <span className="field-label">体温（空でもよい）</span>
          <div className="temp-field">
            <input
              type="text"
              className="input"
              aria-label="体温"
              inputMode="decimal"
              value={tempText}
              onChange={(event) => setTempText(event.target.value)}
            />
            <span>℃</span>
          </div>
        </div>
        <div className="field">
          <span className="field-label">解熱剤</span>
          <div className="seg" role="group" aria-label="解熱剤">
            {ANTIPYRETIC_CHOICES.map((choice) => (
              <button key={choice.label} type="button" aria-pressed={antipyretic === choice.value} onClick={() => setAntipyretic(choice.value)}>
                {choice.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">症状</span>
          <SymptomChips selected={symptoms} onChange={setSymptoms} />
        </div>
        <div className="field">
          <span className="field-label">メモ</span>
          <LimitedTextInput label="メモ" value={memo} max={MEMO_MAX} onChange={setMemo} showCount />
        </div>
        <div className="bottom-sheet-actions">
          <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
            この記録を消す
          </button>
          <button type="button" className="btn btn-primary" disabled={isEmpty || at === null} onClick={save}>
            保存する
          </button>
        </div>
      </BottomSheet>
      {confirming && <ConfirmDelete message={c1DeleteEntry(entry)} onConfirm={confirmDelete} onCancel={() => setConfirming(false)} />}
    </>
  );
}
