import { useRef, useState, type ChangeEvent } from 'react';
import { version } from '../../package.json';
import type { ImportPlan, ReadyApp } from '../app/useAppData';
import { childDisplayName } from '../domain/children';
import { CHILD_NAME_MAX, IMPORT_MAX_BYTES, MAX_CHILDREN } from '../domain/limits';
import { APP_NAME, c2DeleteChild, c3SameChild, E7_BAD_FILE, EC_CHANGED_ELSEWHERE } from '../domain/messages';
import type { Child } from '../domain/types';
import { readFileAsText } from '../platform/files';
import type { MergeDecision } from '../storage/backup';
import { BottomSheet } from '../ui/BottomSheet';
import { ConfirmDelete, ConfirmDialog } from '../ui/ConfirmDialog';
import { HomeScreenSteps, NotesList } from '../ui/Guides';
import { clipText, LimitedTextInput } from '../ui/LimitedTextInput';

/** 画面に 1 つだけ出す知らせ。誤りは role="alert"、結果は role="status" で出す */
export interface Notice {
  kind: 'error' | 'info';
  text: string;
}

/** 読み込みの途中。「同じ子か」を、候補の 1 人ずつに聞いている */
interface PendingImport {
  plan: ImportPlan;
  /** いま聞いている候補の位置 */
  index: number;
  decision: MergeDecision;
}

interface RenameDialogProps {
  child: Child;
  /** 「保存する」。失敗したら窓の中に出す文、成功なら null を返す */
  onSave: (name: string) => string | null;
  onClose: () => void;
}

/** 呼び名を変える窓。10 文字で入力が止まる。空にすると「こども 1」のように番号で呼ぶ */
function RenameDialog({ child, onSave, onClose }: RenameDialogProps) {
  const [name, setName] = useState(child.name);
  const [error, setError] = useState<string | null>(null);
  return (
    <BottomSheet label="呼び名を変える" onClose={onClose} error={error} onClearError={() => setError(null)}>
      <LimitedTextInput label="呼び名" value={name} max={CHILD_NAME_MAX} onChange={setName} placeholder="呼び名（10 文字まで）" showCount />
      <div className="bottom-sheet-actions">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          やめる
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setError(onSave(clipText(name.trim(), CHILD_NAME_MAX)))}>
          保存する
        </button>
      </div>
    </BottomSheet>
  );
}

interface SettingsScreenProps {
  app: ReadyApp;
  /** 画面に出す知らせ（無ければ null）。次にボタンを押すと、App が消す */
  notice: Notice | null;
  onNotice: (notice: Notice) => void;
}

/** S5 設定。子どもの登録と、記録の持ち出し（書き出し・読み込み）、注意書き */
export function SettingsScreen({ app, notice, onNotice }: SettingsScreenProps) {
  const { children, entries } = app.data;
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** 知らせを出す所。押したボタンの近くに出す */
  const [noticePlace, setNoticePlace] = useState<'children' | 'transfer'>('children');
  const [renaming, setRenaming] = useState<Child | null>(null);
  const [deleting, setDeleting] = useState<Child | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);

  const showNotice = (place: 'children' | 'transfer', kind: Notice['kind'], text: string) => {
    setNoticePlace(place);
    onNotice({ kind, text });
  };

  const noticeAt = (place: 'children' | 'transfer') =>
    notice !== null && noticePlace === place ? (
      <p className={notice.kind === 'error' ? 'alert' : 'info'} role={notice.kind === 'error' ? 'alert' : 'status'}>
        {notice.text}
      </p>
    ) : null;

  const addChild = () => {
    const failure = app.appendChild();
    if (failure !== null) {
      showNotice('children', 'error', failure);
    }
  };

  const removeChild = (child: Child) => {
    setDeleting(null);
    const failure = app.deleteChild(child.id);
    if (failure !== null) {
      showNotice('children', 'error', failure);
    }
  };

  /** 「同じ子か」を聞き終えた（または聞く相手がいない）ので、いまの記録に足す */
  const finishImport = (plan: ImportPlan, decision: MergeDecision) => {
    setPendingImport(null);
    const result = app.importBackup(plan.incoming, decision);
    showNotice('transfer', result.ok ? 'info' : 'error', result.ok ? result.value : result.error);
  };

  const receiveBackupText = (text: string) => {
    const plan = app.readBackup(text);
    if (!plan.ok) {
      showNotice('transfer', 'error', plan.error);
    } else if (plan.value.candidates.length === 0) {
      finishImport(plan.value, {});
    } else {
      setPendingImport({ plan: plan.value, index: 0, decision: {} });
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // 同じファイルをもう一度選べるように、欄を空に戻す
    input.value = '';
    if (file === undefined) {
      return;
    }
    if (file.size > IMPORT_MAX_BYTES) {
      // 大きすぎるファイル（動画など）は、読まない
      showNotice('transfer', 'error', E7_BAD_FILE);
      return;
    }
    readFileAsText(file).then(receiveBackupText, () => showNotice('transfer', 'error', E7_BAD_FILE));
  };

  /** C3 の答えを受けて、次の候補へ進む。最後の候補なら足す */
  const answerSameChild = (pending: PendingImport, isSameChild: boolean) => {
    const candidate = pending.plan.candidates[pending.index];
    const decision = isSameChild ? { ...pending.decision, [candidate.incomingChildId]: candidate.currentChildId } : pending.decision;
    if (pending.index + 1 < pending.plan.candidates.length) {
      setPendingImport({ plan: pending.plan, index: pending.index + 1, decision });
    } else {
      finishImport(pending.plan, decision);
    }
  };

  return (
    <div className="screen settings-screen">
      <section className="card">
        <h2 className="card-title">子ども</h2>
        <ul className="child-list">
          {children.map((child) => (
            <li key={child.id} className="child-row">
              <span className="child-name">{childDisplayName(children, child.id)}</span>
              <button type="button" className="btn btn-quiet" onClick={() => setRenaming(child)}>
                名前を変える
              </button>
              <button type="button" className="btn btn-quiet btn-danger-text" onClick={() => setDeleting(child)}>
                消す
              </button>
            </li>
          ))}
        </ul>
        <div className="add-child">
          <button type="button" className="btn" onClick={addChild}>
            子どもを足す
          </button>
          <span className="add-child-rest">あと {Math.max(0, MAX_CHILDREN - children.length)} 人</span>
        </div>
        {noticeAt('children')}
      </section>

      <section className="card">
        <h2 className="card-title">記録の持ち出し</h2>
        <div className="transfer-actions">
          <button type="button" className="btn" onClick={app.exportBackup}>
            ファイルに書き出す
          </button>
          <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
            ファイルから読み込む
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          className="visually-hidden"
          accept="application/json,.json"
          aria-label="読み込むファイル"
          tabIndex={-1}
          onChange={handleFileChange}
        />
        <p className="card-help">機種を替えるとき、もう 1 台と記録を合わせるときに使います。</p>
        {noticeAt('transfer')}
      </section>

      <section className="card">
        <h2 className="card-title">使う前に（注意書き）</h2>
        <details>
          <summary>5 つの注意を読む</summary>
          <NotesList />
        </details>
      </section>

      <section className="card">
        <h2 className="card-title">ホーム画面に置く方法</h2>
        <details>
          <summary>手順を見る</summary>
          <HomeScreenSteps />
        </details>
      </section>

      <section className="card">
        <h2 className="card-title">このアプリについて</h2>
        <p className="about">
          {APP_NAME}　版 {version}
        </p>
        <p className="about">診断や判定はしません。</p>
      </section>

      {renaming !== null && (
        <RenameDialog
          child={renaming}
          onSave={(name) => {
            const failure = app.changeChildName(renaming.id, name);
            if (failure === EC_CHANGED_ELSEWHERE) {
              // その子が、ほかの画面で消えていた。窓を閉じて、画面に文を出す
              setRenaming(null);
              showNotice('children', 'error', failure);
              return null;
            }
            if (failure === null) {
              setRenaming(null);
            }
            return failure;
          }}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting !== null && (
        <ConfirmDelete
          message={c2DeleteChild(childDisplayName(children, deleting.id), entries.filter((e) => e.childId === deleting.id).length)}
          onConfirm={() => removeChild(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
      {pendingImport !== null && (
        <ConfirmDialog
          key={pendingImport.index}
          message={c3SameChild(pendingImport.plan.candidates[pendingImport.index].displayName)}
          onCancel={() => setPendingImport(null)}
          actions={[
            { label: '同じ子として足す', kind: 'primary', onPress: () => answerSameChild(pendingImport, true) },
            { label: '別の子として足す', onPress: () => answerSameChild(pendingImport, false) },
            { label: 'やめる', kind: 'quiet', initialFocus: true, onPress: () => setPendingImport(null) },
          ]}
        />
      )}
    </div>
  );
}
