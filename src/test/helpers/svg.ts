/**
 * SVG の見た目の属性（fill、stroke など）を、その要素から親へたどって読む。
 * SVG では、要素に書いていない見た目の属性は親の <g> から受け継ぐので、要素だけを見ても分からない。
 * どこにも書いていなければ null。
 */
export function inheritedAttribute(element: Element, name: string): string | null {
  let current: Element | null = element;
  while (current !== null) {
    const value = current.getAttribute(name);
    if (value !== null) {
      return value;
    }
    current = current.parentElement;
  }
  return null;
}

/** 子の要素を持たない <text> と <tspan>（描かれた文字の 1 かたまりずつ）を、書かれた順に返す */
export function drawnTextElements(svg: Element): Element[] {
  return Array.from(svg.querySelectorAll('text, tspan')).filter((element) => element.children.length === 0);
}

/** 数の属性（x、y など）を読む。属性が無い、または数でなければ、その場でテストを落とす */
export function numberAttribute(element: Element, name: string): number {
  const raw = element.getAttribute(name);
  const value = raw === null ? Number.NaN : Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`<${element.tagName}> の ${name} が数として読めません（${String(raw)}）`);
  }
  return value;
}
