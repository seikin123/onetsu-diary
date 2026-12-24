import './chart.css';
import { CHART_VIEW_SIZE, type ChartModel } from './model';

/** この日数を超えたら、横軸の文字を小さくして、隣の日と重ならないようにする */
const SMALL_LABEL_FROM_DAYS = 4;

/**
 * 画面のグラフ。ChartModel を描くだけ。
 * 体温の点と線は 1 色で、熱の高さで色や太さを変えない。解熱剤は縦の線（飲み薬は実線、坐薬は点線）。
 */
export function ChartSvg(props: { model: ChartModel }) {
  const { plot, points, medLines, yTicks, days, hourTicks } = props.model;
  const noonTicks = hourTicks.filter((tick) => tick.hour === 12);
  const labelFontSize = days.length > SMALL_LABEL_FROM_DAYS ? 7 : 9;

  return (
    <svg
      className="chart-svg"
      role="img"
      aria-label="体温のグラフ"
      viewBox={`0 0 ${CHART_VIEW_SIZE.width} ${CHART_VIEW_SIZE.height}`}
    >
      <g className="chart-grid">
        {yTicks.slice(1).map((tick) => (
          <line key={tick.celsius} x1={plot.left} y1={tick.y} x2={plot.right} y2={tick.y} />
        ))}
      </g>
      <g className="chart-axis">
        <line x1={plot.left} y1={plot.bottom} x2={plot.right} y2={plot.bottom} />
        <line x1={plot.left} y1={plot.top} x2={plot.left} y2={plot.bottom} />
        <line x1={plot.right} y1={plot.top} x2={plot.right} y2={plot.bottom} />
        {days.slice(1).map((day) => (
          <line key={day.startMs} x1={day.startX} y1={plot.top} x2={day.startX} y2={plot.bottom} strokeDasharray="2 3" />
        ))}
        {noonTicks.map((tick) => (
          <line key={tick.x} x1={tick.x} y1={plot.bottom} x2={tick.x} y2={plot.bottom + 4} />
        ))}
      </g>
      <g className="chart-med">
        {medLines.map((med) => (
          <g key={med.entryId}>
            <line
              x1={med.x}
              y1={plot.top}
              x2={med.x}
              y2={plot.bottom}
              strokeDasharray={med.route === 'suppository' ? '4 3' : undefined}
            />
            <path d={`M${med.x - 3.5} ${plot.top - 9} ${med.x + 3.5} ${plot.top - 9} ${med.x} ${plot.top - 2}z`} />
          </g>
        ))}
      </g>
      {points.length > 1 && (
        <polyline className="chart-line" points={points.map((point) => `${point.x},${point.y}`).join(' ')} />
      )}
      <g className="chart-points">
        {points.map((point) => (
          <circle key={point.entryId} cx={point.x} cy={point.y} r="3.4" />
        ))}
      </g>
      <g className="chart-y-labels" fontSize="9" textAnchor="end">
        {yTicks.map((tick) => (
          <text key={tick.celsius} x={plot.left - 5} y={tick.y + 3}>
            {tick.celsius}
          </text>
        ))}
      </g>
      <g className="chart-x-labels" fontSize={labelFontSize} textAnchor="middle">
        {noonTicks.map((tick) => (
          <text key={tick.x} x={tick.x} y={plot.bottom + 13}>
            12 時
          </text>
        ))}
        {days.map((day) => (
          <text key={day.startMs} className="chart-day-label" x={day.centerX} y={plot.bottom + 25}>
            {day.label}
          </text>
        ))}
      </g>
    </svg>
  );
}
