import { childDisplayName } from '../domain/children';
import type { Child, ChildId } from '../domain/types';

interface ChildTabsProps {
  /** 登録してある子ども（並び順のまま） */
  childList: Child[];
  selectedId: ChildId;
  onSelect: (id: ChildId) => void;
  /** 「＋」を押したとき。設定の画面（子どもを足す所）へ移る */
  onOpenSettings: () => void;
}

/** 子どもの切り替え。選んだ子は、ほかのタブでも同じ */
export function ChildTabs({ childList, selectedId, onSelect, onOpenSettings }: ChildTabsProps) {
  return (
    <div className="child-tabs no-print" role="group" aria-label="子ども">
      {childList.map((child) => (
        <button key={child.id} type="button" className="child-tab" aria-pressed={child.id === selectedId} onClick={() => onSelect(child.id)}>
          {childDisplayName(childList, child.id)}
        </button>
      ))}
      <button type="button" className="child-tab child-tab-add" aria-label="設定で子どもを足す" onClick={onOpenSettings}>
        ＋
      </button>
    </div>
  );
}
