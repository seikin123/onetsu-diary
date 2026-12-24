import { useState } from 'react';
import type { ReadyApp } from '../app/useAppData';
import { formatDayLabel, formatTime, startOfLocalDay } from '../domain/datetime';
import { ANTIPYRETIC_LABELS, EC_CHANGED_ELSEWHERE, I3_NO_RECORDS, SYMPTOM_LABELS } from '../domain/messages';
import { formatTemperature } from '../domain/temperature';
import type { Entry } from '../domain/types';
import { EditEntrySheet } from './sheets/EditEntrySheet';

interface DayGroup {
  /** その日のローカル 0 時 */
  dayMs: number;
  label: string;
  /** 新しい時刻が上 */
  entries: Entry[];
}

/**
 * 時刻の昇順に並んだ記録を、日ごとにまとめる。新しい日が上、日の中も新しい時刻が上。
 * 年をまたぐ記録があるときは、見出しに年も出す。
 */
function groupByDayNewestFirst(entries: Entry[]): DayGroup[] {
  if (entries.length === 0) {
    return [];
  }
  const firstYear = new Date(entries[0].at).getFullYear();
  const lastYear = new Date(entries[entries.length - 1].at).getFullYear();
  const withYear = firstYear !== lastYear;

  const groups: DayGroup[] = [];
  for (const entry of [...entries].reverse()) {
    const day = startOfLocalDay(new Date(entry.at));
    const current = groups[groups.length - 1];
    if (current !== undefined && current.dayMs === day.getTime()) {
      current.entries.push(entry);
    } else {
      groups.push({ dayMs: day.getTime(), label: formatDayLabel(day, withYear), entries: [entry] });
    }
  }
  return groups;
}

interface RecordsScreenProps {
  app: ReadyApp;
  /** 選んだ子の記録（時刻の昇順。entriesOfChild の結果） */
  entries: Entry[];
  /** 画面に出す誤りの文（無ければ null）。次にボタンを押すと、App が消す */
  error: string | null;
  onError: (text: string) => void;
}

/** S2 記録。選んだ子どもの記録を、新しい順に並べる。行を押すと、直すか消すかできる（M4） */
export function RecordsScreen({ app, entries, error, onError }: RecordsScreenProps) {
  const [editing, setEditing] = useState<{ entry: Entry; openedAt: Date } | null>(null);

  /**
   * M4 の操作の結果を受ける。成功したら窓を閉じる。
   * 直す記録が、ほかの画面で消えていたとき（EC）は、窓を閉じて、画面に文を出す（このとき null を返す）。
   * ほかの失敗は、窓の中に出す文として返す。
   */
  const settle = (failure: string | null): string | null => {
    if (failure !== null && failure !== EC_CHANGED_ELSEWHERE) {
      return failure;
    }
    setEditing(null);
    if (failure !== null) {
      onError(failure);
    }
    return null;
  };

  return (
    <div className="screen">
      {error !== null && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {entries.length === 0 && <p className="empty">{I3_NO_RECORDS}</p>}
      {groupByDayNewestFirst(entries).map((group) => (
        <section key={group.dayMs} className="day-group">
          <h2 className="day-heading">{group.label}</h2>
          <ul className="record-list">
            {group.entries.map((entry) => (
              <li key={entry.id}>
                <button type="button" className="record-row" onClick={() => setEditing({ entry, openedAt: new Date() })}>
                  <span className="record-time">{formatTime(new Date(entry.at))}</span>
                  <span className="record-body">
                    {entry.tempTenths !== null && <span className="record-temp">{formatTemperature(entry.tempTenths)}℃</span>}
                    {entry.antipyretic !== null && <span>解熱剤（{ANTIPYRETIC_LABELS[entry.antipyretic]}）</span>}
                    {entry.symptoms.map((tag) => (
                      <span key={tag} className="record-symptom">
                        {SYMPTOM_LABELS[tag]}
                      </span>
                    ))}
                    {entry.memo !== '' && <span className="record-memo">{entry.memo}</span>}
                  </span>
                  <span className="record-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing !== null && (
        <EditEntrySheet
          entry={editing.entry}
          now={editing.openedAt}
          onSave={(draft) => {
            const result = app.reviseEntry(editing.entry, draft);
            return settle(result.ok ? null : result.error);
          }}
          onDelete={() => settle(app.deleteEntry(editing.entry.id))}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
