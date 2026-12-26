import { useEffect, useRef, useState } from "react";
import { openPDF, type Book } from "./pdf";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Reader({
  book,
  page,
  go,
}: {
  book: Book;
  page: number;
  go: (n: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<Awaited<ReturnType<typeof openPDF>>>();
  const [error, fail] = useState(false);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    let live = true;
    const promise = openPDF(book.file);
    promise
      .then((d) => {
        if (live) setDoc(d);
      })
      .catch(() => fail(true));
    return () => {
      live = false;
      void promise.then(
        (d) => d.destroy(),
        () => {},
      );
    };
  }, [book]);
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
        const viewport = p.getViewport({
          scale: Math.min(3, 1650 / p.getViewport({ scale: 1 }).width),
        });
        el.width = viewport.width;
        el.height = viewport.height;
        const task = p.render({ canvas: el, viewport });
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
  }, [doc, page]);
  return (
    <>
      <div className="flex items-center gap-2 flex-wrap my-4">
        <button
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(Number(new FormData(e.currentTarget).get("page")));
          }}
        >
          Page{" "}
          <input
            key={page}
            className="w-20"
            type="number"
            required
            min={1}
            max={book.count}
            defaultValue={page}
            name="page"
            aria-label="Page number"
          />{" "}
          / {book.count} <button>Go</button>
        </form>
        <button
          aria-label="Next page"
          disabled={page >= book.count}
          onClick={() => go(page + 1)}
        >
          <ChevronRight />
        </button>
        <select
          value={zoom}
          aria-label="Zoom"
          onChange={(e) => setZoom(+e.target.value)}
        >
          {[1, 1.5, 2, 3].map((z) => (
            <option value={z} key={z}>
              {z * 100}%
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert">Unable to render page.</p>}
      <div className="overflow-auto max-h-[75vh] border border-slate-200">
        <canvas
          ref={canvas}
          style={{ width: zoom * 100 + "%", maxWidth: "none" }}
        />
      </div>
    </>
  );
}
