import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { readingOrder } from "./layout";
import { verify, indexPages } from "./parser";
import { Boundaries, major, type Ranges } from "./ranges";

GlobalWorkerOptions.workerSrc = worker;
export const openPDF = async (file: File) =>
  getDocument({ data: await file.arrayBuffer() }).promise;

async function bookmarkPages(doc: Awaited<ReturnType<typeof openPDF>>) {
  const result: Record<string, number> = {};
  const outline = await doc.getOutline().catch(() => null);
  const entries = [...(outline || [])];
  for (const entry of entries) {
    entries.push(...entry.items);
    const id = major.exec(entry.title.trim())?.[1];
    if (!id || result[id] || !entry.dest) continue;
    try {
      const dest =
        typeof entry.dest === "string"
          ? await doc.getDestination(entry.dest)
          : entry.dest;
      if (!dest?.length) continue;
      const page =
        (typeof dest[0] === "number"
          ? dest[0]
          : await doc.getPageIndex(dest[0])) + 1;
      if (page >= 1 && page <= doc.numPages) result[id] = page;
    } catch {
      /* Some files have stale destinations. The text pass still runs. */
    }
  }
  return result;
}

export type Book = {
  file: File;
  count: number;
  index: ReturnType<typeof indexPages>;
  ranges?: Ranges;
  corrections?: Ranges;
};
export async function scan(
  file: File,
  key: boolean,
  report: (s: string) => void,
): Promise<Book> {
  const doc = await openPDF(file);
  const pages: string[][] = [];
  try {
    const reader = key ? null : new Boundaries(await bookmarkPages(doc));
    for (let i = 1; i <= doc.numPages; i++) {
      report("Indexing page " + i + " of " + doc.numPages);
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const spans = items.filter((item) => "str" in item);
      const lines = readingOrder(spans, page.view[2] - page.view[0]);
      pages.push(lines);
      reader?.add(i, spans, page.view, lines);
      page.cleanup();
      if (
        !key &&
        i === Math.min(40, doc.numPages) &&
        !verify(pages.flat().join(" "))
      ) {
        throw Error(
          "Could not confirm Rosen, eighth edition. Check the title, edition and searchable text in your PDF.",
        );
      }
    }
    const index = indexPages(pages, key);
    if (key && !Object.keys(index.answers).length)
      throw Error("No numbered answers under section headings found.");
    const result = reader?.finish(index.questions, index.review);
    if (result) index.sections = { ...index.sections, ...result.sections };
    if (!key && !Object.keys(index.sections).length)
      throw Error("No numbered sections found. Scans need a text layer.");
    return { file, index, count: doc.numPages, ranges: result?.ranges };
  } finally {
    await doc.destroy();
  }
}
