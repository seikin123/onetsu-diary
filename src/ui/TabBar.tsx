import type { ReactNode } from 'react';

export type TabId = 'input' | 'records' | 'chart' | 'sheet' | 'settings';

const TABS: { id: TabId; label: string }[] = [
  { id: 'input', label: '入力' },
  { id: 'records', label: '記録' },
  { id: 'chart', label: 'グラフ' },
  { id: 'sheet', label: '1 枚' },
  { id: 'settings', label: '設定' },
];

/** タブの絵（24×24）。線の色と太さは styles.css の .tab-icon で決める */
const TAB_ICONS: Record<TabId, ReactNode> = {
  // 体温計
  input: (
    <>
      <path d="M12 3.5A2.5 2.5 0 0 0 9.5 6v7.4a4.5 4.5 0 1 0 5 0V6A2.5 2.5 0 0 0 12 3.5Z" />
      <path d="M12 8.5v6" />
      <circle className="tab-icon-dot" cx="12" cy="16.8" r="1.8" />
    </>
  ),
  // 一覧
  records: (
    <>
      <circle className="tab-icon-dot" cx="5" cy="7" r="1.3" />
      <circle className="tab-icon-dot" cx="5" cy="12" r="1.3" />
      <circle className="tab-icon-dot" cx="5" cy="17" r="1.3" />
      <path d="M9.5 7h10M9.5 12h10M9.5 17h10" />
    </>
  ),
  // 折れ線
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M4.5 15l4.5-5 4 3 6-7" />
    </>
  ),
  // 紙 1 枚
  sheet: (
    <>
      <path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4.5M9 12.5h6M9 16.5h6" />
    </>
  ),
  // つまみ
  settings: (
    <>
      <path d="M4 8h2.5M11.5 8H20M4 16h8.5M17.5 16H20" />
      <circle cx="9" cy="8" r="2.5" />
      <circle cx="15" cy="16" r="2.5" />
    </>
  ),
};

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
          <span className="tab-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              {TAB_ICONS[tab.id]}
            </svg>
          </span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
