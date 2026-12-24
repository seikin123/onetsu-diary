import { addDays, formatDayLabel, startOfLocalDay } from '../domain/datetime';
import { CHART_MAX_C, CHART_MIN_C } from '../domain/limits';
import { entriesInPeriod } from '../domain/period';
import type { AntipyreticRoute, Entry, EntryId, Period } from '../domain/types';

export interface Size {
  width: number;
  height: number;
}

export interface ChartMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_CHART_MARGINS: ChartMargins = { top: 14, right: 12, bottom: 28, left: 36 };

/** 画面のグラフ（ChartSvg）の viewBox の大きさ。余白は DEFAULT_CHART_MARGINS */
export const CHART_VIEW_SIZE: Size = { width: 300, height: 196 };

export interface ChartPoint {
  entryId: EntryId;
  x: number;
  y: number;
  tempTenths: number;
  atMs: number;
}

export interface MedLine {
  entryId: EntryId;
  x: number;
  route: AntipyreticRoute;
}

export interface YTick {
  celsius: number;
  y: number;
}

export interface DayBand {
  startMs: number;
  startX: number;
  endX: number;
  centerX: number;
  label: string;
}

export interface HourTick {
  x: number;
  hour: 6 | 12 | 18;
}

export interface ChartModel {
  plot: { left: number; top: number; right: number; bottom: number };
  /** 体温のある記録。時刻の昇順 */
  points: ChartPoint[];
  /** 解熱剤のある記録。時刻の昇順 */
  medLines: MedLine[];
  /** 35〜42 の 8 本。celsius の昇順 */
  yTicks: YTick[];
  /** period.days 本。label は formatDayLabel */
  days: DayBand[];
  /** 日ごとに 6、12、18 時 */
  hourTicks: HourTick[];
}

const TICK_HOURS = [6, 12, 18] as const;

/** その日のローカルの hour 時ちょうどを、ミリ秒で返す */
function localHourMs(dayStart: Date, hour: number): number {
  const at = new Date(dayStart.getTime());
  at.setHours(hour, 0, 0, 0);
  return at.getTime();
}

/**
 * グラフの座標を計算するだけ。描かない。期間の外の記録は入れない。
 * 座標は丸めない。日の区切りは暦日で求める（24 時間の足し算にしない）。
 */
export function buildChartModel(
  entries: Entry[],
  period: Period,
  size: Size,
  margins: ChartMargins = DEFAULT_CHART_MARGINS,
): ChartModel {
  const plot = {
    left: margins.left,
    top: margins.top,
    right: size.width - margins.right,
    bottom: size.height - margins.bottom,
  };
  const xOf = (ms: number): number =>
    plot.left + ((ms - period.startMs) / (period.endMs - period.startMs)) * (plot.right - plot.left);
  const yOf = (celsius: number): number =>
    plot.bottom - ((celsius - CHART_MIN_C) / (CHART_MAX_C - CHART_MIN_C)) * (plot.bottom - plot.top);

  const points: ChartPoint[] = [];
  const medLines: MedLine[] = [];
  for (const entry of entriesInPeriod(entries, period)) {
    const atMs = new Date(entry.at).getTime();
    const x = xOf(atMs);
    if (entry.tempTenths !== null) {
      points.push({ entryId: entry.id, x, y: yOf(entry.tempTenths / 10), tempTenths: entry.tempTenths, atMs });
    }
    if (entry.antipyretic !== null) {
      medLines.push({ entryId: entry.id, x, route: entry.antipyretic });
    }
  }

  const yTicks: YTick[] = [];
  for (let celsius = CHART_MIN_C; celsius <= CHART_MAX_C; celsius += 1) {
    yTicks.push({ celsius, y: yOf(celsius) });
  }

  const firstDay = startOfLocalDay(new Date(period.startMs));
  const days: DayBand[] = [];
  const hourTicks: HourTick[] = [];
  for (let index = 0; index < period.days; index += 1) {
    const dayStart = addDays(firstDay, index);
    const startX = xOf(dayStart.getTime());
    const endX = xOf(addDays(firstDay, index + 1).getTime());
    days.push({
      startMs: dayStart.getTime(),
      startX,
      endX,
      centerX: (startX + endX) / 2,
      label: formatDayLabel(dayStart),
    });
    for (const hour of TICK_HOURS) {
      hourTicks.push({ x: xOf(localHourMs(dayStart, hour)), hour });
    }
  }

  return { plot, points, medLines, yTicks, days, hourTicks };
}
