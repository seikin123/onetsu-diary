import { useState } from 'react';
import { ChartSvg } from '../chart/ChartSvg';
import { buildChartModel, CHART_VIEW_SIZE } from '../chart/model';
import { I3_NO_RECORDS } from '../domain/messages';
import { entriesInPeriod, resolvePeriod } from '../domain/period';
import type { Entry } from '../domain/types';

const DAY_OPTIONS = [3, 7] as const;

/** 凡例。点、実線、点線の意味を出す */
function ChartLegend() {
  return (
    <ul className="chart-legend" aria-label="凡例">
      <li>
        <svg className="chart-legend-mark" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="3.4" />
        </svg>
        体温（℃）
      </li>
      <li>
        <svg className="chart-legend-mark" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4.5 0 11.5 0 8 6z" />
          <line x1="8" y1="0" x2="8" y2="16" />
        </svg>
        解熱剤・飲み薬
      </li>
      <li>
        <svg className="chart-legend-mark" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4.5 0 11.5 0 8 6z" />
          <line x1="8" y1="0" x2="8" y2="16" strokeDasharray="3 2" />
        </svg>
        解熱剤・坐薬
      </li>
    </ul>
  );
}

/**
 * S3 グラフ。選んだ子の記録（entriesOfChild の結果）を受け取り、3 日か 7 日の体温を図に出す。
 * 右端は、最後の記録がある日。開いたときは 3 日。
 */
export function ChartScreen(props: { entries: Entry[] }) {
  const [days, setDays] = useState<3 | 7>(3);
  const period = resolvePeriod(props.entries, days);
  const model =
    period === null ? null : buildChartModel(entriesInPeriod(props.entries, period), period, CHART_VIEW_SIZE);

  return (
    <div className="screen chart-screen">
      <div className="seg" role="group" aria-label="期間">
        {DAY_OPTIONS.map((option) => (
          <button key={option} type="button" aria-pressed={days === option} onClick={() => setDays(option)}>
            {`${option} 日`}
          </button>
        ))}
      </div>
      <div className="chart-frame">
        {model === null ? <p className="empty">{I3_NO_RECORDS}</p> : <ChartSvg model={model} />}
      </div>
      {model !== null && <ChartLegend />}
    </div>
  );
}
