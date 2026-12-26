// Native PDF text spans arrive in drawing order, which can interleave columns.
export type Span = {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL: boolean;
};
type Line = { left: number; right: number; y: number; text: string };
export function readingOrder(items: Span[], width: number) {
  const rows: Line[] = [];
  let active: Line | undefined;
  for (const item of items) {
    const [, , , , x, y] = item.transform;
    const gap = active ? x - active.right : 0;
    if (
      active &&
      (Math.abs(y - active.y) > Math.max(4, item.height * 0.55) ||
        gap > width * 0.04 ||
        gap < -width * 0.08)
    )
      active = undefined;
    if (item.str.trim()) {
      if (!active) {
        active = { left: x, right: x + item.width, y, text: item.str };
        rows.push(active);
      } else {
        active.text += (gap > item.height * 0.15 ? " " : "") + item.str;
        active.right = Math.max(active.right, x + item.width);
      }
    } else if (active && item.str.length) active.text += " ";
    if (item.hasEOL) active = undefined;
  }
  const middle = width / 2;
  const ordered: string[] = [];
  let band: Line[] = [];
  function flush() {
    const left = band.filter((r) => r.left < middle);
    const right = band.filter((r) => r.left >= middle);
    // Require evidence for both columns so indented math stays in place.
    const columnar =
      left.length >= 2 &&
      right.length >= 2 &&
      right.some((r) => r.left < middle + width * 0.1) &&
      Math.min(...left.map((r) => r.y)) <= Math.max(...right.map((r) => r.y)) &&
      Math.min(...right.map((r) => r.y)) <= Math.max(...left.map((r) => r.y));
    for (const row of columnar ? [...left, ...right] : band)
      ordered.push(row.text.trim());
    band = [];
  }
  for (const row of rows.sort((a, b) => b.y - a.y || a.left - b.left)) {
    const s = row.text.trim();
    if (
      (row.left < middle && row.right > middle + width * 0.015) ||
      /^(?:exercises|review questions|chapter review|supplementary exercises|key terms and results|(?:1[0-3]|[1-9])\.\d{1,2}(?:\s+[A-Z].*)?)$/i.test(
        s,
      )
    ) {
      flush();
      ordered.push(s);
    } else band.push(row);
  }
  flush();
  return ordered;
}
