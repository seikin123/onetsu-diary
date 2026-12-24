/** viewBox（"0 0 420 594" の形）から、幅と高さを読む。読めなければ null */
function readViewBoxSize(svg: SVGSVGElement): { width: number; height: number } | null {
  const parts = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null;
  const [, , width, height] = parts;
  return width > 0 && height > 0 ? { width, height } : null;
}

/** SVG の文字列を、絵として読み込む */
function loadSvgImage(svgText: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('SVG を絵として読み込めませんでした'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  });
}

/** canvas の中身を PNG にする */
function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('PNG を作れませんでした'));
      } else {
        resolve(blob);
      }
    }, 'image/png');
  });
}

/**
 * 画面にある SVG を、幅 widthPx の PNG にする。高さは viewBox の比から出す。背景は白で塗る。
 * 元の SVG は書き換えない（写しに大きさを付けて使う）。失敗したら reject する。
 */
export async function svgToPngBlob(svg: SVGSVGElement, widthPx: number): Promise<Blob> {
  const viewBox = readViewBoxSize(svg);
  if (viewBox === null) throw new Error('SVG に viewBox がありません');
  const heightPx = Math.round((widthPx * viewBox.height) / viewBox.width);

  // 大きさの無い SVG は、ブラウザによっては絵として描けないので、写しに幅と高さを付ける
  const copy = svg.cloneNode(true);
  if (!(copy instanceof SVGSVGElement)) throw new Error('SVG を写せませんでした');
  copy.setAttribute('width', String(widthPx));
  copy.setAttribute('height', String(heightPx));
  const image = await loadSvgImage(new XMLSerializer().serializeToString(copy));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('canvas を使えませんでした');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, widthPx, heightPx);
  context.drawImage(image, 0, 0, widthPx, heightPx);
  return canvasToPngBlob(canvas);
}
