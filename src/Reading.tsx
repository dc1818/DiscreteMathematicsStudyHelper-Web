import { useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Play,
  SlidersHorizontal,
} from "lucide-react";
import { connection, sectionLabel, sectionVideos, type Video } from "./course";
import { rangeLabel, type Range } from "./ranges";
import type { Book } from "./pdf";

function Lecture({
  item,
  active,
  watched,
  watch,
}: {
  item: Video;
  active: boolean;
  watched: boolean;
  watch: (v: Video) => void;
}) {
  return (
    <button
      className="lecture"
      aria-current={active ? "true" : undefined}
      onClick={() => watch(item)}
    >
      <span className="play">
        <Play fill="currentColor" />
      </span>
      <span>
        <span className="meta">
          Video {item.number} · {item.duration}
          {watched && <Check aria-label="Watched" />}
        </span>
        {item.title}
      </span>
    </button>
  );
}

type VideoLinksProps = {
  id: string;
  video: Video;
  watched: string[];
  watch: (v: Video) => void;
};
export function VideoLinks({ id, video, watched, watch }: VideoLinksProps) {
  const [expanded, expand] = useState(false);
  const links = sectionVideos(id);
  if (!links.length) return <p>No lectures are mapped to this reading.</p>;
  const primary = links.filter((v) => connection(v, id) === "Primary");
  const direct = links.filter((v) => connection(v, id) === "Direct");
  const background = links.filter((v) => connection(v, id) === "Background");
  const render = (item: Video) => (
    <Lecture
      key={item.id}
      item={item}
      active={item === video}
      watched={watched.includes(item.id)}
      watch={watch}
    />
  );
  return (
    <div className="matches">
      <button
        className="mobileMatches"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <Play />
        Videos for § {id} ({links.length})<ChevronRight />
      </button>
      <div className="matchItems">
        <h3>Videos for § {id}</h3>
        {primary.length > 0 && (
          <>
            <small>Primary lectures · {primary.length}</small>
            {primary.map(render)}
          </>
        )}
        {direct.length > 0 && (
          <details open={!primary.length || direct.includes(video)}>
            <summary>
              Also covers § {id} · {direct.length}
            </summary>
            {direct.map(render)}
          </details>
        )}
        {background.length > 0 && (
          <details
            open={
              !(primary.length + direct.length) || background.includes(video)
            }
          >
            <summary>Background · {background.length}</summary>
            {background.map(render)}
          </details>
        )}
      </div>
    </div>
  );
}

type SectionsProps = {
  refs: string[];
  unit: Video[];
  current: string;
  read: (id: string) => void;
  completed: string[];
  book?: Book;
};
export function UnitReadings({
  refs,
  unit,
  current,
  read,
  completed,
  book,
}: SectionsProps) {
  if (!refs.length) return null;
  return (
    <div className="readings">
      <small>Readings in this unit</small>
      {refs.map((s) => {
        const matches = unit.filter((v) => connection(v, s));
        const range = book?.corrections?.[s] ?? book?.ranges?.[s];
        return (
          <button key={s} aria-pressed={current === s} onClick={() => read(s)}>
            <BookOpen />
            <span className="flex-1">
              {sectionLabel(s)}
              <span className="sub">
                {matches.length === 1 ? "Video " : "Videos "}
                {matches.map((v) => v.number).join(", ")}
              </span>
              {range && <span className="sub">{rangeLabel(range)}</span>}
            </span>
            {completed.includes(s) ? <Check /> : <ChevronRight />}
          </button>
        );
      })}
    </div>
  );
}

export function PageSettings({
  book,
  id,
  save,
}: {
  book: Book;
  id: string;
  save: (value?: Range) => Promise<void>;
}) {
  const auto = book.ranges?.[id];
  const custom = book.corrections?.[id];
  const range = custom ?? auto;
  const [editing, edit] = useState(!range);
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  async function apply(r?: Range) {
    setBusy(true);
    try {
      await save(r);
      warn("");
      edit(!r && !auto);
    } catch {
      warn("Could not save these pages in this browser.");
    } finally {
      setBusy(false);
    }
  }
  if (!editing)
    return (
      <button className="adjust" onClick={() => edit(true)}>
        <SlidersHorizontal />
        {custom ? "Edit saved pages" : "Adjust pages"}
      </button>
    );
  return (
    <div className="box limits">
      <strong>
        {range ? "Adjust reading pages" : "Confirm the reading pages"}
      </strong>
      <p>
        {!range && "The start or end of this reading couldn’t be verified. "}Use
        PDF page numbers for {sectionLabel(id)}. Only these pages will appear in
        Read.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const first = Number(data.get("first")),
            last = Number(data.get("last"));
          if (first > last) {
            warn("The last page must come after or match the first.");
            return;
          }
          if (first === 1 && last === book.count && book.count > 1) {
            warn("Select only the section, not the full document.");
            return;
          }
          void apply({
            first,
            last,
            top: first === auto?.first ? auto.top : 0,
            bottom: last === auto?.last ? auto.bottom : 1,
          });
        }}
      >
        <label>
          First PDF page
          <input
            name="first"
            type="number"
            min={1}
            max={book.count}
            required
            defaultValue={
              range?.first ?? book.index.sections[id] ?? book.index.review[id]
            }
          />
        </label>
        <label>
          Last PDF page
          <input
            name="last"
            type="number"
            min={1}
            max={book.count}
            required
            defaultValue={range?.last}
          />
        </label>
        <button disabled={busy} className="primary">
          Save pages
        </button>
        {range && (
          <button
            disabled={busy}
            type="button"
            onClick={() => {
              edit(false);
              warn("");
            }}
          >
            Cancel
          </button>
        )}
      </form>
      {custom && (
        <button disabled={busy} onClick={() => apply()}>
          <ArrowLeft />
          Restore automatic detection
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
