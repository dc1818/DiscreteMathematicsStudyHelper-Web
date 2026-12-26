import { useState, useEffect, lazy, Suspense } from "react";
import { get, set, del, createStore } from "idb-keyval";
import {
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  ArrowRight,
  Play,
  Search,
  MonitorPlay,
  Library,
  Network,
  FolderOpen,
  ExternalLink,
  Layers,
  LockKeyhole,
} from "lucide-react";
import { units, videos, initial, type Progress, type Video } from "./course";
import type { Book } from "./pdf";
const Reader = lazy(() => import("./Reader"));
const db = createStore("discrete-math-v1", "study");
const mapped = new Set(videos.flatMap((v) => [v.section, ...v.related]));
type Session = Progress & { location?: { section: string; step: number } };
const tabs = ["Overview", "Study", "Library"];
const steps = ["Watch", "Read", "Practice"];
function Graph() {
  const points = Array.from({ length: 12 }, (_, i) => [
    180 + 124 * Math.cos((i * Math.PI) / 6),
    140 + 124 * Math.sin((i * Math.PI) / 6),
  ]);
  return (
    <svg viewBox="0 0 360 280" className="graph" aria-hidden="true">
      {points.map(([x, y], i) => (
        <g key={i}>
          {[1, 3, 5].map((k) => (
            <line
              key={k}
              x1={x}
              y1={y}
              x2={points[(i + k) % 12][0]}
              y2={points[(i + k) % 12][1]}
              stroke="#9dbcb9"
              opacity=".55"
            />
          ))}
        </g>
      ))}
      {points.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i % 3 ? 5 : 8}
          fill={i % 3 ? "#ddf8ed" : "#ffbd73"}
        />
      ))}
    </svg>
  );
}
function Player({ video }: { video: Video }) {
  const [url, local] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <>
      {url ? (
        <video controls src={url} />
      ) : (
        <iframe
          title={video.title}
          src={"https://www.youtube-nocookie.com/embed/" + video.id}
          allowFullScreen
          allow="encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      <div className="flex flex-wrap items-center gap-4 mt-3">
        <a
          href={"https://www.youtube.com/watch?v=" + video.id}
          target="_blank"
          rel="noreferrer"
        >
          YouTube <ExternalLink />
        </a>
        {url ? (
          <button onClick={() => local("")}>Use YouTube</button>
        ) : (
          <label className="link">
            <FolderOpen /> Play local video
            <input
              className="sr-only"
              type="file"
              accept="video/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) local(URL.createObjectURL(file));
              }}
            />
          </label>
        )}
      </div>
    </>
  );
}

export function DiscreteMath({
  onProgress,
}: {
  onProgress?: (progress: Omit<Progress, "notes" | "pages">) => void;
}) {
  const [p, change] = useState(initial),
    [ready, loaded] = useState(false),
    [error, warn] = useState("");
  const [books, library] = useState<(Book | undefined)[]>([]),
    [status, report] = useState(""),
    [owns, confirmOwn] = useState(false);
  const [tab, show] = useState(0),
    [step, stage] = useState(0),
    [query, search] = useState(""),
    [filter, select] = useState("All units");
  const [section, choose] = useState(""),
    [answer, reveal] = useState(""),
    [keyView, keyMode] = useState(false);
  useEffect(() => {
    Promise.all([
      get<Session>("progress", db),
      get<Book>("book", db),
      get<Book>("key", db),
    ])
      .then(([saved, b, k]) => {
        if (saved) {
          const { location, ...progress } = saved;
          change(progress);
          if (location && b) {
            choose(location.section);
            stage(location.step);
          }
        }
        library([b, k]);
        loaded(true);
      })
      .catch(() =>
        warn(
          "Browser storage is unavailable. Enable site storage to save your work.",
        ),
      );
  }, []);
  useEffect(() => {
    if (ready) {
      const { notes, pages, ...summary } = p;
      onProgress?.(summary);
      void set("progress", { ...p, location: { section, step } }, db).catch(
        () => warn("Progress could not be saved. Check browser storage."),
      );
    }
  }, [p, ready, section, step]);
  const [book, key] = books;
  const video = videos.find((v) => v.id === p.current) ?? videos[0];
  const unit = units.find((u) => u.includes(video))!;
  const index = units.indexOf(unit);
  const sec = section || video.section;
  const refs = [
    ...new Set(unit.flatMap((v) => [v.section, ...v.related])),
  ].filter(Boolean);
  const extra = Object.keys(book?.index.sections ?? {}).filter(
    (s) => !mapped.has(s),
  );
  const optional = !!book?.index.review[sec];
  const pageId = keyView ? "key" : sec;
  const source = keyView ? key : book;
  const page = Math.min(
    source?.count || 1,
    p.pages[pageId] ||
      source?.index.sections[sec] ||
      source?.index.review[sec] ||
      1,
  );
  const patch = (data: Partial<Progress>) =>
    change((prev) => ({ ...prev, ...data }));
  const toggle = (
    field: "watched" | "read" | "solved" | "saved",
    id: string,
  ) => {
    const list = p[field];
    patch({
      [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    });
  };
  function open(v: Video) {
    patch({ current: v.id });
    show(1);
    choose("");
    stage(0);
    reveal("");
    keyMode(false);
    window.scrollTo(0, 0);
  }
  function read(id: string, n?: number, isKey = false) {
    show(1);
    choose(id);
    stage(1);
    keyMode(isKey);
    reveal("");
    if (n) patch({ pages: { ...p.pages, [isKey ? "key" : id]: n } });
    window.scrollTo(0, 0);
  }
  async function update(i: number, file?: File) {
    const name = i ? "key" : "book";
    report("Preparing PDF…");
    warn("");
    try {
      let b: Book | undefined;
      if (file) {
        b = await (await import("./pdf")).scan(file, !!i, report);
        await set(name, b, db);
      } else await del(name, db);
      library((prev) => {
        const next = prev.slice();
        next[i] = b;
        return next;
      });
      if (!i) {
        patch({ pages: {} });
        choose("");
        stage(0);
      }
      keyMode(false);
      reveal("");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not save this file.");
    } finally {
      report("");
    }
  }
  const questions = Object.entries(book?.index.questions ?? {}).filter(([id]) =>
    id.startsWith(sec + "/"),
  );
  const visible = units.filter(
    (u) =>
      (filter === "All units" ||
        (filter === "Saved"
          ? p.saved.includes(u[0].id)
          : u.some((v) => !p.watched.includes(v.id)))) &&
      u.some((v) =>
        [v.title, v.section, v.topic, ...v.related]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
  );
  const percent = Math.round((100 * p.watched.length) / videos.length);
  const importPrompt = (
    <div className="box">
      <BookOpen />
      <h2>Use your own textbook</h2>
      <p>
        Import your copy of Rosen’s eighth edition to read and practice in this
        browser.
      </p>
      <button className="primary" onClick={() => show(2)}>
        Open library <ArrowRight />
      </button>
    </div>
  );
  return (
    <div className="dm" inert={!ready && !error}>
      <header>
        <div className="wrap flex items-center justify-between flex-wrap gap-3">
          <strong className="flex items-center gap-2 text-lg">
            <Network size={25} /> Study Helper
          </strong>
          <nav>
            {tabs.map((t, i) => (
              <button key={t} aria-pressed={tab === i} onClick={() => show(i)}>
                {[<Layers />, <MonitorPlay />, <Library />][i]}
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="wrap">
        {error && <p role="alert">{error}</p>}
        {!ready && !error && <p role="status">Opening local study data…</p>}
        {tab === 0 && (
          <>
            <section className="hero">
              <Graph />
              <div className="relative">
                <small>Study course &nbsp; / &nbsp; Rosen · 8th edition</small>
                <h1>Discrete Mathematics</h1>
                <p>
                  {videos.length} lectures by Trefor Bazett &nbsp; · &nbsp;{" "}
                  {units.length} study units
                </p>
                <button onClick={() => show(1)}>
                  <Play fill="currentColor" />
                  {p.watched.length || video.number > 1 || step > 0
                    ? "Resume course"
                    : "Start course"}
                </button>
              </div>
            </section>
            <div className="progress flex gap-4 items-center">
              <b>Video progress</b>
              <progress
                aria-label="Video progress"
                value={p.watched.length}
                max={videos.length}
              />
              {p.watched.length} / {videos.length} <b>{percent}%</b>
            </div>
            {book && (
              <div className="flex gap-4 flex-wrap mt-3">
                <span>{p.read.length} readings finished</span>
                <span>{p.solved.length} exercises completed</span>
                {extra.length > 0 && (
                  <details className="w-full">
                    <summary className="cursor-pointer font-semibold">
                      Additional reading · {extra.length} sections without
                      lectures
                    </summary>
                    {extra.map((s) => (
                      <button key={s} onClick={() => read(s)}>
                        {p.read.includes(s) && <Check />}§ {s}
                      </button>
                    ))}
                  </details>
                )}
              </div>
            )}
            <section className="flex flex-wrap items-center justify-between gap-3 my-5">
              <h2>Course outline</h2>
              <div className="flex gap-2 flex-wrap">
                <label className="search">
                  <Search />
                  <input
                    placeholder="Search lessons"
                    aria-label="Search lessons"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Filter units"
                  value={filter}
                  onChange={(e) => select(e.target.value)}
                >
                  {["All units", "Unfinished", "Saved"].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </div>
            </section>
            <div className="list">
              {visible.map((u) => {
                const first = u[0],
                  done = u.every((v) => p.watched.includes(v.id));
                return (
                  <div className="row" key={first.id}>
                    <button
                      className="course"
                      onClick={() =>
                        open(u.find((v) => !p.watched.includes(v.id)) || first)
                      }
                    >
                      <span className={done ? "num done" : "num"}>
                        {done ? (
                          <Check />
                        ) : (
                          String(units.indexOf(u) + 1).padStart(2, "0")
                        )}
                      </span>
                      <span className="flex-1">
                        <b>{first.topic}</b>
                        <span className="sub">
                          {first.section && "§ " + first.section + "  ·  "}
                          {u.length === 1
                            ? first.title
                            : u.length +
                              " lectures  ·  Videos " +
                              first.number +
                              "–" +
                              u.at(-1)!.number}
                        </span>
                      </span>
                      <ChevronRight />
                    </button>
                    <button
                      aria-label={"Save " + first.topic}
                      aria-pressed={p.saved.includes(first.id)}
                      onClick={() => toggle("saved", first.id)}
                    >
                      <Bookmark
                        fill={
                          p.saved.includes(first.id) ? "currentColor" : "none"
                        }
                      />
                    </button>
                  </div>
                );
              })}
              {!visible.length && (
                <p className="p-6">No units match this filter.</p>
              )}
            </div>
          </>
        )}
        {tab === 1 && (
          <>
            <button onClick={() => show(0)}>← Course outline</button>
            <h2 className="my-4">
              {section && section !== video.section
                ? "Textbook · " + section
                : "Unit " + (index + 1) + " · " + video.topic}
            </h2>
            <div className="study">
              <aside>
                <small>Lectures</small>
                {unit.map((v) => (
                  <button
                    key={v.id}
                    aria-pressed={video === v && step === 0}
                    onClick={() => open(v)}
                  >
                    {p.watched.includes(v.id) ? <Check /> : <Play />}
                    <span>
                      {v.title}
                      <span className="sub">{v.duration}</span>
                    </span>
                  </button>
                ))}
                {refs.length > 0 && (
                  <>
                    <small>Rosen · 8th edition</small>
                    {refs.map((s) => (
                      <button key={s} onClick={() => read(s)}>
                        <BookOpen />
                        {s === video.section ? "Section " : "Related "}
                        {s}
                        {p.read.includes(s) && <Check />}
                      </button>
                    ))}
                  </>
                )}
                {units[index + 1] && (
                  <button onClick={() => open(units[index + 1][0])}>
                    Next unit <ArrowRight />
                  </button>
                )}
              </aside>
              <article>
                <nav>
                  {steps.slice(0, optional ? 2 : sec ? 3 : 1).map((s, i) => (
                    <button
                      key={s}
                      aria-pressed={step === i}
                      onClick={() => {
                        if (i === 0) choose("");
                        stage(i);
                        keyMode(false);
                        reveal("");
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </nav>
                {step === 0 ? (
                  <>
                    <Player video={video} key={video.id} />
                    <h3>{video.title}</h3>
                    <div className="flex gap-3 flex-wrap">
                      <button
                        className="primary"
                        onClick={() => toggle("watched", video.id)}
                      >
                        <Check />
                        {p.watched.includes(video.id)
                          ? "Completed · Undo"
                          : "Mark watched"}
                      </button>
                      {unit.at(-1) !== video ? (
                        <button onClick={() => open(videos[video.number])}>
                          Next lecture <ArrowRight />
                        </button>
                      ) : (
                        video.section && (
                          <button onClick={() => read(video.section)}>
                            Read § {video.section} <ArrowRight />
                          </button>
                        )
                      )}
                    </div>
                  </>
                ) : !book ? (
                  importPrompt
                ) : step === 1 && source ? (
                  <>
                    <h3>{keyView ? "Answer file" : sec}</h3>
                    {!keyView && !optional && !book.index.sections[sec] && (
                      <p>
                        Section heading not detected. Enter the PDF page below
                        to save your place.
                      </p>
                    )}
                    <Suspense fallback="Loading reader…">
                      <Reader
                        key={pageId}
                        book={source}
                        page={page}
                        go={(n) =>
                          patch({ pages: { ...p.pages, [pageId]: n } })
                        }
                      />
                    </Suspense>
                    {!keyView && (
                      <button
                        className="primary mt-3"
                        onClick={() => toggle("read", sec)}
                      >
                        {p.read.includes(sec) ? "Read · Undo" : "Mark as read"}
                      </button>
                    )}
                    {!optional && (
                      <button
                        onClick={() => {
                          stage(2);
                          keyMode(false);
                        }}
                      >
                        {keyView
                          ? "Back to exercises"
                          : "Practice this section"}{" "}
                        <ArrowRight />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <h3>
                      Section {sec} · {questions.length} exercises
                    </h3>
                    <p>
                      Check formulas and diagrams on the source page. Compare
                      your work with available odd-numbered answers.
                    </p>
                    {!questions.length && (
                      <button onClick={() => read(sec)}>
                        Browse the original pages
                      </button>
                    )}
                    {questions.length > 0 && (
                      <p>
                        {
                          questions.filter(([id]) => p.solved.includes(id))
                            .length
                        }{" "}
                        of {questions.length} completed
                      </p>
                    )}
                    {questions.map(([id, q]) => {
                      const a =
                        key?.index.answers[id] || book.index.answers[id];
                      return (
                        <div className="box" key={id}>
                          <b>
                            {id.split("/")[1]}. {q.text}
                          </b>
                          <textarea
                            aria-label={"Work for " + id}
                            placeholder="Write your solution…"
                            value={p.notes[id] || ""}
                            onChange={(e) =>
                              patch({
                                notes: { ...p.notes, [id]: e.target.value },
                              })
                            }
                          />
                          <button onClick={() => read(sec, q.page)}>
                            Page {q.page}
                          </button>
                          {a && (
                            <button
                              onClick={() => reveal(answer === id ? "" : id)}
                            >
                              {answer === id ? "Hide" : "Reveal"} answer
                            </button>
                          )}
                          <button onClick={() => toggle("solved", id)}>
                            {p.solved.includes(id)
                              ? "Completed · Undo"
                              : "Mark complete"}
                          </button>
                          {a && answer === id && (
                            <p>
                              {a.text}{" "}
                              <button
                                onClick={() =>
                                  read(sec, a.page, !!key?.index.answers[id])
                                }
                              >
                                Answer page {a.page}
                              </button>
                            </p>
                          )}
                        </div>
                      );
                    })}
                    {refs.includes(sec) &&
                      (refs.indexOf(sec) < refs.length - 1 ? (
                        <button
                          className="primary"
                          onClick={() => read(refs[refs.indexOf(sec) + 1])}
                        >
                          Read § {refs[refs.indexOf(sec) + 1]} <ArrowRight />
                        </button>
                      ) : (
                        units[index + 1] && (
                          <button
                            className="primary"
                            onClick={() => open(units[index + 1][0])}
                          >
                            Next unit <ArrowRight />
                          </button>
                        )
                      ))}
                  </>
                )}
              </article>
            </div>
          </>
        )}
        {tab === 2 && (
          <>
            <h2>Textbook library</h2>
            <p className="flex items-center gap-2">
              <LockKeyhole />
              Files stay in this browser. Clearing site data removes your files
              and progress.
            </p>
            <label>
              <input
                type="checkbox"
                checked={owns}
                onChange={(e) => confirmOwn(e.target.checked)}
              />{" "}
              I own the files I’m importing.
            </label>
            {[
              "Rosen · Discrete Mathematics and Its Applications, 8th edition",
              "Optional answer PDF",
            ].map((title, i) => {
              const b = books[i];
              return (
                <section className="box" key={title}>
                  <h3>{title}</h3>
                  {b ? (
                    <>
                      <p>
                        {b.file.name} · {b.count} pages ·{" "}
                        {Object.keys(b.index.sections).length} sections ·{" "}
                        {Object.keys(b.index.questions).length} exercises ·{" "}
                        {Object.keys(b.index.answers).length} answers
                      </p>
                      <button
                        disabled={!!status}
                        onClick={() => {
                          if (window.confirm("Remove this PDF and its index?"))
                            void update(i);
                        }}
                      >
                        Remove file
                      </button>
                    </>
                  ) : (
                    <>
                      <p>
                        {i
                          ? "Use a searchable key with section headings and numbered answers."
                          : "Choose a searchable PDF. The reader checks the title, author, edition and subject before indexing."}
                      </p>
                      <input
                        type="file"
                        aria-label={title}
                        accept="application/pdf"
                        disabled={!ready || !owns || !!status}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void update(i, file);
                          e.target.value = "";
                        }}
                      />
                    </>
                  )}
                </section>
              );
            })}
            <p role="status">{status}</p>
            {book && (
              <>
                {[book.index.sections, book.index.review].map((group, i) => (
                  <section key={i}>
                    <h3>
                      {i ? "Optional chapter material" : "Browse sections"}
                    </h3>
                    {Object.keys(group).map((s) => (
                      <button key={s} onClick={() => read(s)}>
                        {s}
                      </button>
                    ))}
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
