import { useState } from 'react';
import { MEMO_MAX } from '../../domain/limits';
import type { SymptomTag } from '../../domain/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { clipText, LimitedTextInput } from '../../ui/LimitedTextInput';
import { SymptomChips } from '../../ui/SymptomChips';

interface SymptomMemoSheetProps {
  initialSymptoms: SymptomTag[];
  initialMemo: string;
  /** 足す先の記録に、体温か解熱剤がある（症状とメモが空でも、中身のある記録になる） */
  hasOtherContent: boolean;
  /** 「記録する」。失敗したら窓の中に出す文、成功なら null を返す */
  onSubmit: (symptoms: SymptomTag[], memo: string) => string | null;
  onClose: () => void;
}

/** M2 症状・メモ。症状は押すたびに付く、外れる。メモは 40 文字で止まる */
export function SymptomMemoSheet({ initialSymptoms, initialMemo, hasOtherContent, onSubmit, onClose }: SymptomMemoSheetProps) {
  const [symptoms, setSymptoms] = useState<SymptomTag[]>(initialSymptoms);
  const [memo, setMemo] = useState(initialMemo);
  const [error, setError] = useState<string | null>(null);
  const isEmpty = !hasOtherContent && symptoms.length === 0 && memo.trim() === '';

  return (
    <BottomSheet label="症状・メモ" onClose={onClose} error={error} onClearError={() => setError(null)}>
      <SymptomChips selected={symptoms} onChange={setSymptoms} />
      <LimitedTextInput label="メモ" value={memo} max={MEMO_MAX} onChange={setMemo} placeholder="メモ（40 文字まで）" showCount />
      <div className="bottom-sheet-actions">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          やめる
        </button>
        <button type="button" className="btn btn-primary" disabled={isEmpty} onClick={() => setError(onSubmit(symptoms, clipText(memo, MEMO_MAX)))}>
          記録する
        </button>
      </div>
    </BottomSheet>
  );
}
