import type { Ref } from 'react';
import type { ChartModel } from '../chart/model';
import { sheetOmitted } from '../domain/messages';
import { SHEET_SIZE, type SheetListRow, type SheetModel, type SheetSymptomRow } from './model';

/*
 * 色・線・文字の形は、すべて SVG の属性で書く（class や外の CSS は、画像にしたときに効かない）。
 * 紙に刷るので、黒と灰色だけで描く。
 */
const INK = '#000000';
const DARK_GRAY = '#555555';
const MID_GRAY = '#888888';
const LIGHT_GRAY = '#cccccc';
const PAPER = '#ffffff';

/** 見出し・表・一覧の左端と右端 */
const LEFT = 40;
const RIGHT = 396;

/** この日数を超えたら、日ごとの文字を小さくして、隣の日と重ならないようにする */
const SMALL_LABEL_FROM_DAYS = 4;

const CHART_LEGEND = '● 体温（℃）　▼ 太い実線 = 解熱剤・飲み薬　▼ 太い点線 = 解熱剤・坐薬';

/** 症状の表。見出しの行 + 症状の行 */
const TABLE_HEADING_Y = 348;
const TABLE_TOP = 354;
const TABLE_ROW_HEIGHT = 11.5;
const TABLE_LABEL_RIGHT = 126;

/*
 * 解熱剤とメモの一覧。1 列で、文字の大きさは行数によらず 1 つ。
 * 縦: SHEET_LIST_MAX_LINES（13）行めの文字の下端が 474.5 + 7.6 × 12 + 1.4 ≒ 567.1 で、注記の線（570）の上に収まる。
 * 横: 日時の列 9.6 + 本文 SHEET_LIST_LINE_UNITS（46）= 55.6 文字ぶん × 6.2 ≒ 344.7 で、右端は 384.7（枠の右端 396 の内側）。
 */
const LIST_HEADING_Y = 464;
const LIST_FIRST_Y = 474.5;
/** A4 に余白 8mm で刷ると、約 2.9mm */
const LIST_FONT_SIZE = 6.2;
const LIST_LINE_STEP = 7.6;
/** 日時の列の幅（全角 1 文字 = 1）。いちばん長い "12/24(木) 14:32" が 8.8 */
const LIST_AT_UNITS = 9.6;

const NOTE_LINE_Y = 570;
const NOTE_TEXT_Y = 581;

/** B グラフ。S3 と同じ決まりで、6・12・18 時に目盛りを入れる */
function SheetChart(props: { chart: ChartModel }) {
  const { plot, points, medLines, yTicks, days, hourTicks } = props.chart;
  const isManyDays = days.length > SMALL_LABEL_FROM_DAYS;

  return (
    <g>
      <g stroke={LIGHT_GRAY} strokeWidth="0.8">
        {yTicks.slice(1, -1).map((tick) => (
          <line key={tick.celsius} x1={plot.left} y1={tick.y} x2={plot.right} y2={tick.y} />
        ))}
        {hourTicks.map((tick) => (
          <line key={tick.x} x1={tick.x} y1={plot.top} x2={tick.x} y2={plot.bottom} strokeDasharray="1 3" />
        ))}
      </g>
      <g stroke={MID_GRAY} strokeWidth="0.8">
        {days.slice(1).map((day) => (
          <line key={day.startMs} x1={day.startX} y1={plot.top} x2={day.startX} y2={plot.bottom} />
        ))}
      </g>
      <rect
        x={plot.left}
        y={plot.top}
        width={plot.right - plot.left}
        height={plot.bottom - plot.top}
        fill="none"
        stroke={INK}
        strokeWidth="1"
      />
      <g stroke={INK} strokeWidth="2">
        {medLines.map((med) => (
          <line
            key={med.entryId}
            x1={med.x}
            y1={plot.top}
            x2={med.x}
            y2={plot.bottom}
            strokeDasharray={med.route === 'suppository' ? '5 3' : undefined}
          />
        ))}
      </g>
      <g fill={INK}>
        {medLines.map((med) => (
          <path
            key={med.entryId}
            d={`M${med.x - 4} ${plot.top - 9} ${med.x + 4} ${plot.top - 9} ${med.x} ${plot.top - 1}z`}
          />
        ))}
      </g>
      {points.length > 1 && (
        <polyline
          fill="none"
          stroke={INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
          points={points.map((point) => `${point.x},${point.y}`).join(' ')}
        />
      )}
      <g fill={INK} stroke={PAPER} strokeWidth="1">
        {points.map((point) => (
          <circle key={point.entryId} cx={point.x} cy={point.y} r="3.2" />
        ))}
      </g>
      <g fill={INK} fontSize="9" textAnchor="end">
        {yTicks.map((tick) => (
          <text key={tick.celsius} x={plot.left - 5} y={tick.y + 3}>
            {tick.celsius}
          </text>
        ))}
      </g>
      <g fill={DARK_GRAY} fontSize={isManyDays ? 7 : 8} textAnchor="middle">
        {hourTicks.map((tick) => (
          <text key={tick.x} x={tick.x} y={plot.bottom + 10}>
            {tick.hour}
          </text>
        ))}
      </g>
      <g fill={INK} fontSize={isManyDays ? 9 : 10} fontWeight="700" textAnchor="middle">
        {days.map((day) => (
          <text key={day.startMs} x={day.centerX} y={plot.bottom + 25}>
            {day.label}
          </text>
        ))}
      </g>
      <text x={plot.left} y={plot.bottom + 40} fontSize="8" fill={DARK_GRAY}>
        {CHART_LEGEND}
      </text>
    </g>
  );
}

/** C 症状の表。行は症状 7 種、列は日。その日に 1 回でも記録があれば ○（グラフの体温の点 ● と見分けるため、塗らない） */
function SymptomTable(props: { dayLabels: string[]; rows: SheetSymptomRow[] }) {
  const { dayLabels, rows } = props;
  const columnWidth = (RIGHT - TABLE_LABEL_RIGHT) / dayLabels.length;
  const bottom = TABLE_TOP + TABLE_ROW_HEIGHT * (rows.length + 1);
  const rowTop = (line: number): number => TABLE_TOP + TABLE_ROW_HEIGHT * line;
  const columnCenter = (day: number): number => TABLE_LABEL_RIGHT + columnWidth * (day + 0.5);

  return (
    <g>
      <text x={LEFT} y={TABLE_HEADING_Y} fontSize="11" fontWeight="700" fill={INK}>
        症状
      </text>
      <g stroke={LIGHT_GRAY} strokeWidth="0.8">
        {rows.map((row, index) => (
          <line key={row.tag} x1={LEFT} y1={rowTop(index + 1)} x2={RIGHT} y2={rowTop(index + 1)} />
        ))}
      </g>
      <g stroke={INK} strokeWidth="0.8" fill="none">
        <rect x={LEFT} y={TABLE_TOP} width={RIGHT - LEFT} height={bottom - TABLE_TOP} />
        {dayLabels.map((label, day) => (
          <line
            key={label}
            x1={TABLE_LABEL_RIGHT + columnWidth * day}
            y1={TABLE_TOP}
            x2={TABLE_LABEL_RIGHT + columnWidth * day}
            y2={bottom}
          />
        ))}
      </g>
      <g fill={INK} fontSize={dayLabels.length > SMALL_LABEL_FROM_DAYS ? 7.5 : 8.5} textAnchor="middle">
        {dayLabels.map((label, day) => (
          <text key={label} x={columnCenter(day)} y={rowTop(0) + 8.3}>
            {label}
          </text>
        ))}
      </g>
      <g fill={INK} fontSize="8.5">
        {rows.map((row, index) => (
          <text key={row.tag} x={LEFT + 6} y={rowTop(index + 1) + 8.3}>
            {row.label}
          </text>
        ))}
      </g>
      <g fill="none" stroke={INK} strokeWidth="1">
        {rows.map((row, index) =>
          row.marks.map((isMarked, day) =>
            isMarked ? (
              <circle
                key={`${row.tag}-${day}`}
                cx={columnCenter(day)}
                cy={rowTop(index + 1) + TABLE_ROW_HEIGHT / 2}
                r="2.6"
              />
            ) : null,
          ),
        )}
      </g>
    </g>
  );
}

/** 各記録が一覧の何行目から始まるかを返す（0 始まり）。firstLine は最初の記録の行 */
function startLinesOf(rows: SheetListRow[], firstLine: number): number[] {
  const startLines: number[] = [];
  let nextLine = firstLine;
  for (const row of rows) {
    startLines.push(nextLine);
    nextLine += row.lines.length;
  }
  return startLines;
}

/**
 * D 解熱剤とメモ。時刻の順に 1 列で並べる。文字は切らず、折り返した行は本文の列にそろえる。
 * 省いた記録があるときは、一番上（古い側）に「ほか n 件」を 1 行出す。
 */
function EntryList(props: { rows: SheetListRow[]; omittedCount: number }) {
  const { rows, omittedCount } = props;
  const textX = LEFT + LIST_AT_UNITS * LIST_FONT_SIZE;
  const lineY = (line: number): number => LIST_FIRST_Y + line * LIST_LINE_STEP;
  const startLines = startLinesOf(rows, omittedCount > 0 ? 1 : 0);

  return (
    <g>
      <text x={LEFT} y={LIST_HEADING_Y} fontSize="11" fontWeight="700" fill={INK}>
        解熱剤とメモ
      </text>
      {omittedCount > 0 && (
        <text x={LEFT} y={lineY(0)} fontSize={LIST_FONT_SIZE} fill={DARK_GRAY}>
          {sheetOmitted(omittedCount)}
        </text>
      )}
      <g fill={INK} fontSize={LIST_FONT_SIZE}>
        {rows.map((row, index) => (
          <g key={row.entryId}>
            <text x={LEFT} y={lineY(startLines[index])}>
              {row.atLabel}
            </text>
            {row.lines.map((line, lineIndex) => (
              <text key={lineIndex} x={textX} y={lineY(startLines[index] + lineIndex)}>
                {line}
              </text>
            ))}
          </g>
        ))}
      </g>
    </g>
  );
}

/**
 * A4 1 枚の絵。SheetModel を描くだけ。印刷と画像は、この同じ絵から作る。
 * ref で <svg> の要素を外へ渡す（画像にするときに使う）。
 */
export function SheetSvg(props: { model: SheetModel; ref?: Ref<SVGSVGElement> }) {
  const { model, ref } = props;

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${SHEET_SIZE.width} ${SHEET_SIZE.height}`}
      role="img"
      aria-label="受診用の 1 枚"
      fontFamily="sans-serif"
    >
      <rect width={SHEET_SIZE.width} height={SHEET_SIZE.height} fill={PAPER} />
      <text x={LEFT} y="44" fontSize="17" fontWeight="700" fill={INK}>
        {model.childName}
      </text>
      <text x={LEFT} y="62" fontSize="10" fill={INK}>
        {model.periodLabel}
      </text>
      <text x={RIGHT} y="44" fontSize="9" fill={DARK_GRAY} textAnchor="end">
        {model.createdLabel}
      </text>
      <SheetChart chart={model.chart} />
      <SymptomTable dayLabels={model.dayLabels} rows={model.symptomRows} />
      <EntryList rows={model.listRows} omittedCount={model.omittedCount} />
      <line x1={LEFT} y1={NOTE_LINE_Y} x2={RIGHT} y2={NOTE_LINE_Y} stroke={LIGHT_GRAY} strokeWidth="0.8" />
      <text x={LEFT} y={NOTE_TEXT_Y} fontSize="7.5" fill={DARK_GRAY}>
        {model.note}
      </text>
    </svg>
  );
}
