import './styles.css';
import { useState, type MouseEvent } from 'react';
import { useAppData, type BrokenApp, type ReadyApp } from './app/useAppData';
import { childDisplayName } from './domain/children';
import { entriesOfChild } from './domain/entry';
import { E6_SAVE_FAILED, EB_BROKEN_DATA } from './domain/messages';
import { currentEnvironment, type Environment } from './platform/env';
import { ChartScreen } from './screens/ChartScreen';
import { InputScreen } from './screens/InputScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { RecordsScreen } from './screens/RecordsScreen';
import { SettingsScreen, type Notice } from './screens/SettingsScreen';
import { SheetScreen } from './screens/SheetScreen';
import { BottomSheet } from './ui/BottomSheet';
import { ChildTabs } from './ui/ChildTabs';
import { InAppBrowserBanner } from './ui/InAppBrowserBanner';
import { TabBar, type TabId } from './ui/TabBar';

/** 保存してある記録を読めなかったときの窓。中身をファイルに残すか、新しく始めるかを選ぶ（閉じられない） */
function BrokenDataDialog({ app }: { app: BrokenApp }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <BottomSheet label="壊れた記録" hideTitle centered error={error} onClearError={() => setError(null)}>
      <p className="alert" role="alert">
        {EB_BROKEN_DATA}
      </p>
      <div className="confirm-actions">
        <button type="button" className="btn" onClick={app.exportBroken}>
          壊れた記録をファイルに書き出す
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setError(app.startFresh())}>
          新しく始める
        </button>
      </div>
    </BottomSheet>
  );
}

interface MainProps {
  app: ReadyApp;
  env: Environment;
  notice: Notice | null;
  onNotice: (notice: Notice) => void;
}

/** S1〜S5。子どもの切り替え、選んだタブの画面、下のタブを出す */
function Main({ app, env, notice, onNotice }: MainProps) {
  const [tab, setTab] = useState<TabId>('input');
  /** 「時刻を変える」で選んだ時刻。子どもを切り替えても残し、ほかのタブへ移ったら「いま」に戻す */
  const [customAt, setCustomAt] = useState<Date | null>(null);
  const { data, selectedChildId } = app;
  const entries = entriesOfChild(data, selectedChildId);
  const error = notice?.kind === 'error' ? notice.text : null;
  const showError = (text: string) => onNotice({ kind: 'error', text });

  const changeTab = (next: TabId) => {
    if (next !== tab) {
      setCustomAt(null);
    }
    setTab(next);
  };

  return (
    <>
      {tab !== 'settings' && (
        <ChildTabs childList={data.children} selectedId={selectedChildId} onSelect={app.selectChild} onOpenSettings={() => changeTab('settings')} />
      )}
      <main className="app-main">
        {tab === 'input' && (
          <InputScreen key={selectedChildId} app={app} error={error} onError={showError} customAt={customAt} onCustomAtChange={setCustomAt} />
        )}
        {tab === 'records' && <RecordsScreen app={app} entries={entries} error={error} onError={showError} />}
        {tab === 'chart' && <ChartScreen entries={entries} />}
        {tab === 'sheet' && <SheetScreen childName={childDisplayName(data.children, selectedChildId)} entries={entries} env={env} />}
        {tab === 'settings' && <SettingsScreen app={app} notice={notice} onNotice={onNotice} />}
      </main>
      <TabBar current={tab} onSelect={changeTab} />
    </>
  );
}

/** アプリの枠。B1 の帯、はじめての案内（S0）、S1〜S5 を出し分ける */
export function App() {
  const app = useAppData();
  const [env] = useState(currentEnvironment);
  /** 画面に 1 つだけ出す知らせ（誤りの文、読み込みの結果）。次にボタンを押したら消す */
  const [notice, setNotice] = useState<Notice | null>(null);

  const clearNoticeOnButton = (event: MouseEvent<HTMLDivElement>) => {
    if (notice !== null && event.target instanceof Element && event.target.closest('button') !== null) {
      setNotice(null);
    }
  };

  return (
    <div className="app" onClickCapture={clearNoticeOnButton}>
      <InAppBrowserBanner env={env} />
      {app.status === 'broken' && <BrokenDataDialog app={app} />}
      {app.status === 'ready' && app.memoryOnly && (
        <p className="alert alert-top no-print" role="alert">
          {E6_SAVE_FAILED}
        </p>
      )}
      {app.status === 'ready' && !app.onboarded && <OnboardingScreen onStart={app.finishOnboarding} />}
      {app.status === 'ready' && app.onboarded && <Main app={app} env={env} notice={notice} onNotice={setNotice} />}
    </div>
  );
}
