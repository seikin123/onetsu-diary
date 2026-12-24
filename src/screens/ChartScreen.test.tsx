import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Entry } from '../domain/types';
import { isoAt, makeEntry } from '../test/helpers/fixtures';
import { inheritedAttribute } from '../test/helpers/svg';
import { ChartScreen } from './ChartScreen';

/*
 * グラフの画面（S3）の、見た目の決まりを確かめる。
 * 体温の点は .chart-points の中の <circle>、解熱剤の線は .chart-med の中の <line>。
 */

/** 体温の点の「見た目」（位置を除く）。属性は、親の <g> から受け継ぐ分まで読む */
function pointLook(circle: Element) {
  return {
    r: circle.getAttribute('r'),
    className: circle.getAttribute('class'),
    style: circle.getAttribute('style'),
    parentClassName: circle.parentElement?.getAttribute('class') ?? null,
    fill: inheritedAttribute(circle, 'fill'),
    stroke: inheritedAttribute(circle, 'stroke'),
    strokeWidth: inheritedAttribute(circle, 'stroke-width'),
    opacity: inheritedAttribute(circle, 'opacity'),
  };
}

/** 記録を渡してグラフを描き、解熱剤の線ごとに「点線かどうか」を返す */
function renderMedLineDashes(entries: Entry[]): boolean[] {
  const { container, unmount } = render(<ChartScreen entries={entries} />);
  const dashes = Array.from(container.querySelectorAll('.chart-med line')).map((line) => {
    const dash = inheritedAttribute(line, 'stroke-dasharray');
    return dash !== null && dash !== '' && dash !== 'none';
  });
  unmount();
  return dashes;
}

describe('グラフの画面（熱の高さで見た目を変えない F3-06）', () => {
  it('35.0℃・38.5℃・42.0℃ の点は、色・大きさ・クラス・スタイルがすべて同じ', () => {
    const entries = [
      makeEntry({ id: 'low', at: isoAt(2026, 11, 24, 8, 0), tempTenths: 350 }),
      makeEntry({ id: 'middle', at: isoAt(2026, 11, 24, 12, 0), tempTenths: 385 }),
      makeEntry({ id: 'high', at: isoAt(2026, 11, 24, 14, 0), tempTenths: 420 }),
    ];
    const { container } = render(<ChartScreen entries={entries} />);

    const looks = Array.from(container.querySelectorAll('.chart-points circle')).map(pointLook);

    expect(looks).toEqual([looks[0], looks[0], looks[0]]);
  });
});

describe('グラフの画面（解熱剤の線 F3-04）', () => {
  it('飲み薬の線は実線（stroke-dasharray なし）、坐薬の線は点線（stroke-dasharray あり）', () => {
    const oral = makeEntry({ id: 'oral', at: isoAt(2026, 11, 24, 8, 0), tempTenths: null, antipyretic: 'oral' });
    const suppository = makeEntry({
      id: 'suppository',
      at: isoAt(2026, 11, 24, 14, 0),
      tempTenths: null,
      antipyretic: 'suppository',
    });

    expect({
      oral: renderMedLineDashes([oral]),
      suppository: renderMedLineDashes([suppository]),
    }).toEqual({ oral: [false], suppository: [true] });
  });
});
