import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { verify, indexPages } from "./parser";
GlobalWorkerOptions.workerSrc = worker;
export const openPDF = async (file: File) =>
  getDocument({ data: await file.arrayBuffer() }).promise;

export async function scan(
  file: File,
  key: boolean,
  report: (s: string) => void,
) {
  const doc = await openPDF(file);
  const pages: string[][] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      report("Indexing page " + i + " of " + doc.numPages);
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const lines: string[] = [];
      let line = "",
        y = 0;
      for (const item of items) {
        if (!("str" in item)) continue;
        if (Math.abs(item.transform[5] - y) > 4 && line.trim()) {
          lines.push(line.trim());
          line = "";
        }
        y = item.transform[5];
        line += item.str;
        if (item.hasEOL) {
          if (line.trim()) lines.push(line.trim());
          line = "";
        }
      }
      if (line.trim()) lines.push(line.trim());
      pages.push(lines);
      page.cleanup();
      if (
        !key &&
        i === Math.min(40, doc.numPages) &&
        !verify(pages.flat().join(" "))
      )
        throw Error(
          "Could not confirm Rosen, eighth edition. Check the title, edition and searchable text in your PDF.",
        );
    }
    const index = indexPages(pages, key);
    if (key && !Object.keys(index.answers).length)
      throw Error("No numbered answers under section headings found.");
    if (!key && !Object.keys(index.sections).length)
      throw Error("No numbered sections found. Scans need a text layer.");
    return { file, index, count: doc.numPages };
  } finally {
    await doc.destroy();
  }
}
export type Book = Awaited<ReturnType<typeof scan>>;
