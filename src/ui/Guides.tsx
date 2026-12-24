import { NOTES } from '../domain/messages';

/** 注意書き 5 点（N1〜N5）。はじめての案内と設定に、省かずに出す */
export function NotesList() {
  return (
    <ul className="notes">
      {NOTES.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

/** ホーム画面に置く方法。はじめての案内と設定で、同じ内容を出す */
export function HomeScreenSteps() {
  return (
    <div className="steps">
      <p>iPhone: 共有のボタン →「ホーム画面に追加」</p>
      <p>Android: メニュー →「ホーム画面に追加」</p>
      <p>置いてから使い始めてください。</p>
    </div>
  );
}
