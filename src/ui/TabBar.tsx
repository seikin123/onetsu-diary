export type TabId = 'input' | 'records' | 'chart' | 'sheet' | 'settings';

const TABS: { id: TabId; label: string }[] = [
  { id: 'input', label: '入力' },
  { id: 'records', label: '記録' },
  { id: 'chart', label: 'グラフ' },
  { id: 'sheet', label: '1 枚' },
  { id: 'settings', label: '設定' },
];

interface TabBarProps {
  current: TabId;
  onSelect: (tab: TabId) => void;
}

/** 下のタブ。どの画面にも同じ位置にある */
export function TabBar({ current, onSelect }: TabBarProps) {
  return (
    <nav className="tab-bar no-print" aria-label="画面の切り替え">
      {TABS.map((tab) => (
        <button key={tab.id} type="button" className="tab" aria-current={tab.id === current ? 'page' : undefined} onClick={() => onSelect(tab.id)}>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
