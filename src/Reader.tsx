import { useEffect, useRef, useState } from "react";
import { openPDF, type Book } from "./pdf";
import { bounds, within, rangeLabel, type Range } from "./ranges";
import { ChevronLeft, ChevronRight, Sun, Moon } from "lucide-react";

type Props = {
  book: Book;
  page: number;
  range: Range;
  go: (n: number) => void;
};
export default function Reader({ book, page: requested, range, go }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<Awaited<ReturnType<typeof openPDF>>>();
  const [error, fail] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [night, setNight] = useState(true);
  const page = within(range, requested);
  const [top, bottom] = bounds(range, page);
  const length = range.last - range.first + 1;
  useEffect(() => {
    let live = true;
    const promise = openPDF(book.file);
    promise
      .then((d) => {
        if (live) setDoc(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      void promise.then(
        (d) => d.destroy(),
        () => {},
      );
    };
  }, [book.file]);
  useEffect(() => {
    if (!doc) return;
    let live = true,
      cancel = () => {};
    fail(false);
    doc
      .getPage(page)
      .then((p) => {
        if (!live) return;
        const el = canvas.current!;
        el.parentElement?.scrollTo(0, 0);
        const viewport = p.getViewport({
          scale: Math.min(3, 1650 / p.getViewport({ scale: 1 }).width),
        });
        // Only the assigned rectangle reaches the canvas, even when two
        // sections or the start of practice share one physical PDF page.
        const y = Math.floor(viewport.height * top);
        el.width = viewport.width;
        el.height = Math.max(1, Math.ceil(viewport.height * bottom) - y);
        const task = p.render({
          canvas: el,
          viewport,
          transform: [1, 0, 0, 1, 0, -y],
        });
        cancel = () => task.cancel();
        return task.promise;
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      cancel();
    };
  }, [doc, page, top, bottom]);
  return (
    <section className="reader">
      <div className="pageControls">
        <strong>{rangeLabel(range)}</strong>
        <div className="flex gap-1 items-center">
          <select
            value={zoom}
            aria-label="Zoom"
            onChange={(e) => setZoom(+e.target.value)}
          >
            {[1, 1.25, 1.5, 2, 3].map((z) => (
              <option value={z} key={z}>
                {z * 100}%
              </option>
            ))}
          </select>
          <button
            aria-label={
              night ? "Use original PDF colors" : "Use dark PDF colors"
            }
            title={night ? "Use original PDF colors" : "Use dark PDF colors"}
            onClick={() => setNight(!night)}
          >
            {night ? <Sun /> : <Moon />}
          </button>
        </div>
      </div>
      {length > 1 && (
        <div className="pageNav">
          <button
            aria-label="Previous page"
            disabled={page === range.first}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <label>
            PDF page{" "}
            <select
              value={page}
              aria-label="Page number"
              onChange={(e) => go(within(range, Number(e.target.value)))}
            >
              {Array.from({ length }, (_, i) => (
                <option key={i}>{range.first + i}</option>
              ))}
            </select>
          </label>
          <span aria-live="polite">
            {page - range.first + 1} of {length}
          </span>
          <button
            aria-label="Next page"
            disabled={page === range.last}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {error && <p role="alert">Unable to render this page.</p>}
      <div className="sheet">
        <canvas
          key={[page, top, bottom].join("/")}
          aria-label={"PDF page " + page}
          className={night ? "night" : ""}
          ref={canvas}
          style={{ width: zoom * 100 + "%", maxWidth: "none" }}
        />
      </div>
    </section>
  );
}
