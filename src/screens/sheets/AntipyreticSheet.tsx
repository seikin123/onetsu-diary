import { useState } from 'react';
import { ANTIPYRETIC_LABELS } from '../../domain/messages';
import type { AntipyreticRoute } from '../../domain/types';
import { BottomSheet } from '../../ui/BottomSheet';

const ROUTES: AntipyreticRoute[] = ['oral', 'suppository'];

interface AntipyreticSheetProps {
  /** 種類を押したとき。失敗したら窓の中に出す文、成功なら null を返す */
  onSelect: (route: AntipyreticRoute) => string | null;
  onClose: () => void;
}

/** M3 解熱剤の種類。種類を押すと、すぐ記録する。薬の名前と量は聞かない */
export function AntipyreticSheet({ onSelect, onClose }: AntipyreticSheetProps) {
  const [error, setError] = useState<string | null>(null);
  return (
    <BottomSheet label="解熱剤の種類" onClose={onClose} error={error} onClearError={() => setError(null)}>
      <div className="choice-row">
        {ROUTES.map((route) => (
          <button key={route} type="button" className="btn btn-primary btn-large" onClick={() => setError(onSelect(route))}>
            {ANTIPYRETIC_LABELS[route]}
          </button>
        ))}
      </div>
      <div className="bottom-sheet-actions">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          やめる
        </button>
      </div>
    </BottomSheet>
  );
}
