import { useEffect, useState } from 'react';
import type { ReadyApp } from '../app/useAppData';
import { formatDateTime } from '../domain/datetime';
import type { EntryDraft } from '../domain/entry';
import { E1_TEMP_RANGE, EC_CHANGED_ELSEWHERE, i1Recorded, TEMP_EMPTY_DISPLAY } from '../domain/messages';
import { parseTemperatureDigits } from '../domain/temperature';
import type { AntipyreticRoute, Entry, SymptomTag } from '../domain/types';
import { Keypad } from '../ui/Keypad';
import { AntipyreticSheet } from './sheets/AntipyreticSheet';
import { SymptomMemoSheet } from './sheets/SymptomMemoSheet';
import { TimeSheet } from './sheets/TimeSheet';

/** 「いま」の表示を更新する間隔（ミリ秒） */
const NOW_TICK_MS = 30_000;

type OpenSheet =
  | { kind: 'time'; initial: Date }
  /** target が null なら新しい記録、あればその記録に足す */
  | { kind: 'memo'; target: Entry | null }
  | { kind: 'antipyretic' }
  | null;

/** 押した数字（0〜3 桁）を、体温の表示にする。小数点は自動で入る（"3" → "3"、"38" → "38."、"385" → "38.5"） */
function formatDigits(digits: string): string {
  if (digits === '') {
    return TEMP_EMPTY_DISPLAY;
  }
  return digits.length < 2 ? digits : `${digits.slice(0, 2)}.${digits.slice(2)}`;
}

interface InputScreenProps {
  app: ReadyApp;
  /** 画面に出す誤りの文（無ければ null）。次にボタンを押すと、App が消す */
  error: string | null;
  onError: (text: string) => void;
  /** 「時刻を変える」で選んだ時刻。null なら「いま」で記録する。子どもを切り替えても残すので、App が持つ */
  customAt: Date | null;
  onCustomAtChange: (at: Date | null) => void;
}

/** S1 入力。数字を 3 つ押すと、その時刻の体温が記録される */
export function InputScreen({ app, error, onError, customAt, onCustomAtChange }: InputScreenProps) {
  const childId = app.selectedChildId;
  const [digits, setDigits] = useState('');
  const [now, setNow] = useState(() => new Date());
  /** この画面で最後に記録した 1 件の id */
  const [lastId, setLastId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  // 直前の記録は、いまの記録の中から引く（ほかの画面で消されていたら、出さない）
  const last = lastId === null ? null : (app.data.entries.find((entry) => entry.id === lastId) ?? null);

  // 「いま」の表示を、30 秒ごとと、画面に戻ったときに更新する（端末が寝ている間は、タイマーが止まるため）
  useEffect(() => {
    const tick = () => setNow(new Date());
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    const timer = window.setInterval(tick, NOW_TICK_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  /**
   * 操作の失敗を受ける。相手の子どもや記録が、ほかの画面で消えていたとき（EC）は、
   * 小窓を閉じ、入力を空に戻して、画面に文を出す（このとき null を返す）。ほかの失敗は、そのまま返す。
   */
  const settle = (failure: string | null): string | null => {
    if (failure !== EC_CHANGED_ELSEWHERE) {
      return failure;
    }
    setSheet(null);
    setDigits('');
    onError(failure);
    return null;
  };

  /** 2 の時刻（変えた時刻か、いま）で記録を作る。成功したら直前の記録に出し、時刻を「いま」に戻す */
  const record = (content: Pick<EntryDraft, 'tempTenths' | 'antipyretic' | 'symptoms' | 'memo'>): string | null => {
    const result = app.recordEntry({ childId, at: customAt ?? new Date(), ...content });
    if (!result.ok) {
      return settle(result.error);
    }
    setLastId(result.value.id);
    onCustomAtChange(null);
    setNow(new Date());
    return null;
  };

  const pressDigit = (digit: string) => {
    // 保存に失敗して 3 つ残っているときは、次の数字から入れ直す
    const next = digits.length >= 3 ? digit : digits + digit;
    if (next.length < 3) {
      setDigits(next);
      return;
    }
    const parsed = parseTemperatureDigits(next);
    if (!parsed.ok) {
      onError(E1_TEMP_RANGE);
      setDigits('');
      return;
    }
    const failure = record({ tempTenths: parsed.value, antipyretic: null, symptoms: [], memo: '' });
    if (failure === null) {
      setDigits('');
    } else {
      // 数字は残す
      setDigits(next);
      onError(failure);
    }
  };

  const openTimeSheet = () => {
    const current = new Date();
    setNow(current);
    setSheet({ kind: 'time', initial: customAt ?? current });
  };

  const undoLast = () => {
    if (last === null) {
      return;
    }
    const failure = settle(app.deleteEntry(last.id));
    if (failure === null) {
      setLastId(null);
    } else {
      onError(failure);
    }
  };

  const submitMemo = (target: Entry | null, symptoms: SymptomTag[], memo: string): string | null => {
    if (target === null) {
      const failure = record({ tempTenths: null, antipyretic: null, symptoms, memo });
      if (failure === null) {
        setSheet(null);
      }
      return failure;
    }
    const result = app.reviseEntry(target, {
      childId: target.childId,
      at: new Date(target.at),
      tempTenths: target.tempTenths,
      antipyretic: target.antipyretic,
      symptoms,
      memo,
    });
    if (!result.ok) {
      return settle(result.error);
    }
    setSheet(null);
    return null;
  };

  const selectAntipyretic = (route: AntipyreticRoute): string | null => {
    const failure = record({ tempTenths: null, antipyretic: route, symptoms: [], memo: '' });
    if (failure === null) {
      setSheet(null);
    }
    return failure;
  };

  return (
    <div className="screen input-screen">
      <div className="time-row">
        <p className="time-now">
          <span>{formatDateTime(customAt ?? now)}</span>
          {customAt === null && <span className="time-tag">いま</span>}
        </p>
        <button type="button" className="btn btn-quiet" onClick={openTimeSheet}>
          時刻を変える
        </button>
      </div>

      <div className="temp-box">
        <p className="temp-line">
          <span className={digits === '' ? 'temp-display temp-display-empty' : 'temp-display'} data-testid="temp-display">
            {formatDigits(digits)}
          </span>
          <span className="temp-unit">℃</span>
        </p>
        {error === null ? (
          <p className="temp-hint">数字を 3 つ押すと記録します</p>
        ) : (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
      </div>

      <Keypad onDigit={pressDigit} onBackspace={() => setDigits(digits.slice(0, -1))} />

      <div className="input-actions">
        <button type="button" className="btn" onClick={() => setSheet({ kind: 'antipyretic' })}>
          解熱剤を使った
        </button>
        <button type="button" className="btn" onClick={() => setSheet({ kind: 'memo', target: null })}>
          症状・メモを記録
        </button>
      </div>

      {last !== null && (
        <div key={last.id} className="last-record">
          <p className="last-record-text" data-testid="last-record">
            {`✓ ${i1Recorded(last)}`}
          </p>
          <div className="last-record-actions">
            <button type="button" className="btn btn-quiet" onClick={() => setSheet({ kind: 'memo', target: last })}>
              症状・メモを足す
            </button>
            <button type="button" className="btn btn-quiet" onClick={undoLast}>
              取り消す
            </button>
          </div>
        </div>
      )}

      {sheet?.kind === 'time' && (
        <TimeSheet
          initial={sheet.initial}
          now={now}
          onDecide={(at) => {
            onCustomAtChange(at);
            setSheet(null);
          }}
          onReset={() => {
            onCustomAtChange(null);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'memo' && (
        <SymptomMemoSheet
          initialSymptoms={sheet.target?.symptoms ?? []}
          initialMemo={sheet.target?.memo ?? ''}
          hasOtherContent={sheet.target !== null && (sheet.target.tempTenths !== null || sheet.target.antipyretic !== null)}
          onSubmit={(symptoms, memo) => submitMemo(sheet.target, symptoms, memo)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'antipyretic' && <AntipyreticSheet onSelect={selectAntipyretic} onClose={() => setSheet(null)} />}
    </div>
  );
}
