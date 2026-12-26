import { sectionTitles } from "./course.ts";
import type { Span } from "./layout.ts";

// One-based PDF pages, with vertical fractions of the displayed crop box.
// A range includes both endpoints. Never substitute the entire document.
export type Range = {
  first: number;
  last: number;
  top: number;
  bottom: number;
};
export type Ranges = Record<string, Range>;
export function within(range: Range, n?: number) {
  return n !== undefined &&
    Number.isInteger(n) &&
    n >= range.first &&
    n <= range.last
    ? n
    : range.first;
}
export function bounds(range: Range, n: number) {
  if (n !== within(range, n)) throw Error("Outside reading range");
  return [
    n === range.first ? range.top : 0,
    n === range.last ? range.bottom : 1,
  ];
}
export const fullPage = (page: number): Range => ({
  first: page,
  last: page,
  top: 0,
  bottom: 1,
});
export function rangeLabel(r: Range) {
  return r.first === r.last
    ? "PDF page " + r.first
    : "PDF pages " + r.first + "–" + r.last;
}
type Marker = { page: number; top: number; prior: boolean };
type Candidate = Marker & { score: number };
type Stop = Marker & {
  kind: "exercise" | "chapter" | "review" | "answers";
  label?: string;
};
export const major =
  /^(?:section\s*)?((?:1[0-3]|[1-9])\.[1-9]\d?)(?![.\d])(?:\s*([A-Z].*))?$/i;
const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const order = (a: Marker, b: Marker) => a.page - b.page || a.top - b.top;
function clip(start: Marker, stop: Marker): Range | undefined {
  const samePage = stop.page === start.page;
  const keepLast = samePage || stop.prior;
  const last = stop.page - (keepLast ? 0 : 1);
  const top = Math.max(0, start.top - 0.008);
  const bottom = keepLast ? Math.max(0, stop.top - 0.004) : 1;
  if (
    last < start.page ||
    (last === start.page && bottom <= top) ||
    last - start.page > 60
  )
    return;
  return { first: start.page, last, top, bottom };
}
export class Boundaries {
  private starts = new Map<string, Candidate>();
  private stops: Stop[] = [];
  private firstProblems = new Map<number, Marker[]>();

  private hints: Record<string, number>;
  constructor(hints: Record<string, number> = {}) {
    this.hints = hints;
  }
  add(page: number, spans: Span[], box: number[], lines: string[]) {
    const height = box[3] - box[1],
      width = box[2] - box[0];
    if (height <= 0 || width <= 0) return;
    const rows = spans
      .filter((s) => s.str.trim())
      .map((s) => {
        const size = s.height || Math.hypot(s.transform[2], s.transform[3]);
        return {
          size,
          text: s.str.trim(),
          left: (s.transform[4] - box[0]) / width,
          top: Math.max(0, (box[3] - s.transform[5] - size * 0.91) / height),
        };
      })
      .sort((a, b) => a.top - b.top);
    const contents =
      lines.some((l) =>
        /^(?:brief )?(?:table of )?contents$/i.test(l.trim()),
      ) || lines.filter((l) => major.test(l.trim())).length > 5;
    if (contents) return;
    // Separate page numbers and small running headers from actual content.
    let body = false;
    for (const [i, r] of rows.entries()) {
      const { size, text, left, top } = r;
      if (top > 0.96) continue;
      const marker = { page, top, prior: body };
      const numberedExercises = /^(?:section )?\d+\.\d+\s+exercises$/i.test(
        text,
      );
      const heading = !numberedExercises && major.exec(text);
      const running = top < 0.08 && size < 12;
      if (!running && !/^\d+$/.test(text)) body = true;
      if (
        !running &&
        left < 0.35 &&
        /^(?:[*★∗]\s*){0,2}1\.(?:\s|$)/.test(text)
      ) {
        const points = this.firstProblems.get(page) ?? [];
        points.push(marker);
        this.firstProblems.set(page, points);
      }
      if (heading && left < 0.46) {
        const id = heading[1];
        const hint = this.hints[id] === page;
        const title = heading[2] || rows[i + 1]?.text || "";
        const expected = sectionTitles[id];
        const matches =
          expected && compact(title).startsWith(compact(expected));
        // The desktop release scores large section-number spans over headers
        // and table-of-contents entries. Bookmarks corroborate a page only.
        if ((running && !hint) || size < 9 || /\.{3,}/.test(title)) continue;
        if (
          !hint &&
          size < 14 &&
          !matches &&
          (!heading[2] || !/^\p{Lu}/u.test(heading[2]))
        )
          continue;
        if (!hint && size < 14 && expected && !matches) continue;
        const score =
          (size >= 16 ? 100 : 0) +
          (hint ? 40 : 0) +
          (matches ? 20 : 0) +
          // A weak tie-breaker for the known printing, only after an
          // actual matching Sets heading is present in this document.
          (id === "2.1" && page === 144 && matches ? 5 : 0) +
          Math.min(size, 30);
        const old = this.starts.get(id);
        if (!old || score > old.score)
          this.starts.set(id, { ...marker, score });
        continue;
      }
      if (running) continue;
      const label = compact(text);
      if (label === "exercises" || numberedExercises) {
        this.stops.push({ ...marker, kind: "exercise" });
      } else if (/^answers(?:tothe|to)oddnumberedexercises/.test(label)) {
        this.stops.push({ ...marker, kind: "answers" });
      } else if (
        /^(key terms and results|review questions|chapter review|self[- ]test|supplementary exercises|computer (projects|exercises)|computations and explorations|writing projects)$/i.test(
          text,
        )
      ) {
        this.stops.push({ ...marker, kind: "review", label: text });
      } else if (
        size >= 14 &&
        /^(?:chapter\s*\d{1,2}\b|appendix\b|bibliography$|index$)/i.test(text)
      ) {
        this.stops.push({ ...marker, kind: "chapter" });
      }
    }
  }
  finish(
    questions: Record<string, { page: number }>,
    reviews: Record<string, number>,
  ) {
    const ranges: Ranges = {};
    // Some copies have bookmarks but a decorative section number with
    // no text layer. The bookmark supplies a page, never a guessed offset.
    for (const [id, page] of Object.entries(this.hints)) {
      if (!this.starts.has(id))
        this.starts.set(id, { page, top: 0, prior: false, score: 0 });
    }
    const starts = [...this.starts].sort((a, b) => order(a[1], b[1]));
    const stops: Marker[] = [...starts.map(([, s]) => s), ...this.stops].sort(
      order,
    );
    const sections: Record<string, number> = {};
    for (const [id, start] of starts) {
      sections[id] = start.page;
      let end = stops.find((stop) => order(stop, start) > 0);
      const q = questions[id + "/1"];
      // Section 9.4 can lack a printed Exercises banner. In that case
      // never include pages after the first exercise in the reading.
      if (
        q &&
        q.page >= start.page &&
        (!end ||
          q.page < end.page ||
          (q.page === end.page && !("kind" in end && end.kind === "exercise")))
      ) {
        const first = this.firstProblems
          .get(q.page)
          ?.find((p) => order(p, start) > 0);
        if (first && (!end || order(first, end) < 0)) end = first;
        else if (!first && q.page > start.page && (!end || q.page < end.page))
          end = { page: q.page, top: 0, prior: false };
      }
      if (!end) continue;
      const range = clip(start, end);
      if (range) ranges[id] = range;
    }
    for (const [id, page] of Object.entries(reviews)) {
      const label = id.split(" · ")[1];
      const start = this.stops.find(
        (s) => s.page === page && s.label === label,
      );
      const end = start && stops.find((stop) => order(stop, start) > 0);
      const range = start && end && clip(start, end);
      if (range) ranges[id] = range;
    }
    return { sections, ranges };
  }
}
