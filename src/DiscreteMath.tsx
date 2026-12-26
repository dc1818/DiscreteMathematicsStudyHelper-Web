import { useState, useEffect, lazy, Suspense } from "react";
import { get, set, del, createStore } from "idb-keyval";
import {
  BookOpen,
  BriefcaseBusiness,
  Cloud,
  Bookmark,
  Check,
  ChevronRight,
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
import {
  units,
  videos,
  initial,
  sectionLabel,
  sectionVideos,
  connection,
  type Progress,
  type Video,
} from "./course";
import type { Book } from "./pdf";
import { UnitReadings, VideoLinks, PageSettings } from "./Reading";
import { within, fullPage, type Range } from "./ranges";
import { CloudProgress } from "./Cloud";
import { applyMath, finishMath } from "./sync";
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
  const [entry] = useState(() => window.location.hash);
  const [openedOn] = useState(() => new Date().toDateString());
  const [cloud, showCloud] = useState(entry === "#cloud");
  const [tab, show] = useState(
      entry === "#library"
        ? 2
        : entry === "#daily" || entry === "#study"
          ? 1
          : 0,
    ),
    [step, stage] = useState(0),
    [query, search] = useState(""),
    [filter, select] = useState("All units");
  const [section, choose] = useState(""),
    [answer, reveal] = useState(""),
    [sourcePage, preview] = useState<{ page: number; key: boolean }>();
  const [upgrading, upgradingBook] = useState(false);

  useEffect(() => {
    if (entry)
      history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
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
        if (b && !b.ranges) {
          upgradingBook(true);
          report("Finding reading boundaries…");
          void import("./pdf")
            .then(async ({ scan }) => {
              const indexed = await scan(b.file, false, report);
              await set("book", indexed, db);
              library((prev) => [indexed, prev[1]]);
            })
            .catch(() =>
              warn(
                "Could not update the textbook index. Set the pages for this reading manually or reimport the PDF.",
              ),
            )
            .finally(() => {
              report("");
              upgradingBook(false);
            });
        }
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
  useEffect(() => {
    if (!ready) return;
    const numbers = Object.keys(book?.index.sections ?? {}).filter((id) =>
      /^\d+\.\d+$/.test(id),
    );
    const completed = numbers.filter((id) => p.read.includes(id)).length;
    try {
      localStorage.setItem(
        "study-helper-course",
        JSON.stringify({
          imported: !!book,
          watched: p.watched.length,
          sectionCount: numbers.length,
          completed,
          finished:
            p.watched.length === videos.length && completed === numbers.length,
          title: section ? sectionLabel(section) : video.title,
        }),
      );
    } catch {
      warn(
        "Couldn't update the interview dashboard. Check your browser storage.",
      );
    }
  }, [book, ready, p.watched, p.read, video, section]);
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
  const range = book?.corrections?.[sec] ?? book?.ranges?.[sec];
  const source = sourcePage?.key ? key : book;
  const currentPage = range ? within(range, p.pages[sec]) : undefined;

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
  function open(v: Video, back = "") {
    patch({ current: v.id });
    show(1);
    choose(back);
    stage(0);
    reveal("");
    preview(undefined);
    window.scrollTo(0, 0);
  }
  function read(id: string) {
    if (!connection(video, id)) {
      const links = sectionVideos(id);
      const match =
        links.find((v) => v.section === id) ??
        links.find((v) => connection(v, id) === "Direct") ??
        links[0];
      if (match) patch({ current: match.id });
    }
    show(1);
    choose(id);
    stage(1);
    preview(undefined);
    reveal("");
    window.scrollTo(0, 0);
  }
  async function saveRange(value?: Range) {
    if (!book) return;
    const corrections = { ...book.corrections };
    if (value) corrections[sec] = value;
    else delete corrections[sec];
    const next = { ...book, corrections };
    await set("book", next, db);
    library((prev) => [next, prev[1]]);
    const pages = { ...p.pages };
    delete pages[sec];
    patch({ pages });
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
      preview(undefined);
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
        Open library
      </button>
    </div>
  );
  return (
    <div className="dm" inert={!ready && !error}>
      <header>
        <div className="wrap flex items-center justify-between flex-wrap gap-3">
          <div className="brandLine">
            <strong className="flex items-center gap-2 text-lg">
              <Network size={25} /> Study Helper
            </strong>
            <a href="./interview/index.html">
              <BriefcaseBusiness />
              Interview prep
            </a>
            <button
              aria-label="Cloud progress"
              onClick={() => showCloud(true)}
              disabled={!!status}
            >
              <Cloud />
              <span>Cloud</span>
            </button>
          </div>
          <nav aria-label="Discrete mathematics">
            {tabs.map((t, i) => (
              <button key={t} aria-pressed={tab === i} onClick={() => show(i)}>
                {[<Layers />, <MonitorPlay />, <Library />][i]}
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>
      {ready && cloud && (
        <CloudProgress
          p={p}
          close={() => showCloud(false)}
          save={async (snapshot) => {
            const next = applyMath(p, snapshot);
            await set("progress", { ...next, location: { section, step } }, db);
            change(next);
          }}
        />
      )}
      <main className="wrap">
        {error && <p role="alert">{error}</p>}
        {status && (
          <p className="status" role="status">
            {upgrading ? "Updating saved reading ranges · " : ""}
            {status}
          </p>
        )}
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
            <div className="studyActions">
              <button onClick={() => show(0)}>Course outline</button>
              <a href="./interview/index.html#cards">Create a flashcard</a>
              {entry === "#daily" && new Date().getDay() !== 0 && (
                <button
                  className="primary"
                  onClick={() => {
                    if (
                      new Date().getDay() === 0 ||
                      new Date().toDateString() !== openedOn
                    ) {
                      window.location.assign("./interview/index.html");
                      return;
                    }
                    try {
                      finishMath(section ? sectionLabel(section) : video.title);
                      window.location.assign("./interview/index.html");
                    } catch {
                      warn(
                        "Could not save today’s study block. Check browser storage.",
                      );
                    }
                  }}
                >
                  Finish today’s math block
                </button>
              )}
            </div>
            <h2 className="my-4">
              {step !== 0
                ? sectionLabel(sec)
                : "Unit " + (index + 1) + " · " + video.topic}
            </h2>
            <div className={step === 0 ? "study" : "study reading"}>
              <aside>
                {step === 0 ? (
                  <>
                    <small>Unit lectures</small>
                    {unit.map((v) => (
                      <button
                        key={v.id}
                        className="lecture"
                        aria-pressed={video === v}
                        onClick={() =>
                          open(v, connection(v, section) ? section : "")
                        }
                      >
                        {p.watched.includes(v.id) ? <Check /> : <Play />}
                        <span>
                          <span className="meta">
                            Video {v.number} · {v.duration}
                          </span>
                          {v.title}
                        </span>
                      </button>
                    ))}
                  </>
                ) : (
                  !optional && (
                    <VideoLinks
                      key={sec}
                      id={sec}
                      video={video}
                      watched={p.watched}
                      watch={(v) => open(v, sec)}
                    />
                  )
                )}
                {(step === 0 || refs.includes(sec)) && (
                  <UnitReadings
                    refs={refs}
                    unit={unit}
                    current={step === 0 ? "" : sec}
                    read={read}
                    completed={p.read}
                    book={book}
                  />
                )}
                {step === 0 && units[index + 1] && (
                  <button
                    className="mt-3"
                    onClick={() => open(units[index + 1][0])}
                  >
                    Next unit
                  </button>
                )}
                {step !== 0 && !refs.includes(sec) && (
                  <button onClick={() => show(2)}>Back to library</button>
                )}
              </aside>
              <article>
                <nav>
                  {steps.slice(0, optional ? 2 : sec ? 3 : 1).map((s, i) => (
                    <button
                      key={s}
                      hidden={i === 0 && step !== 0 && !connection(video, sec)}
                      aria-pressed={step === i}
                      onClick={() => {
                        if (i === 0 && !connection(video, sec)) choose("");
                        if (i === 1) choose(sec);
                        stage(i);
                        preview(undefined);
                        reveal("");
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </nav>
                {step === 0 ? (
                  <>
                    {section && (
                      <button
                        className="backRead"
                        onClick={() => read(section)}
                      >
                        Back to {sectionLabel(section)}
                        {currentPage ? " · PDF page " + currentPage : ""}
                      </button>
                    )}
                    <Player video={video} key={video.id} />
                    <h3>{video.title}</h3>
                    {video.section && (
                      <div className="videoReadings">
                        <small>Read with video {video.number}</small>
                        {[video.section, ...video.related].map((id) => (
                          <button key={id} onClick={() => read(id)}>
                            <BookOpen />
                            <span>{sectionLabel(id)}</span>
                            <span className="tag">{connection(video, id)}</span>
                          </button>
                        ))}
                      </div>
                    )}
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
                          Next lecture
                        </button>
                      ) : (
                        video.section && (
                          <button onClick={() => read(video.section)}>
                            Read § {video.section}
                          </button>
                        )
                      )}
                    </div>
                  </>
                ) : !book ? (
                  importPrompt
                ) : step === 1 ? (
                  <>
                    {upgrading ? (
                      <p>
                        Finding section boundaries in your saved copy. Your
                        notes and progress will stay in place.
                      </p>
                    ) : (
                      <>
                        <PageSettings
                          key={sec}
                          book={book}
                          id={sec}
                          save={saveRange}
                        />
                        {range && currentPage && (
                          <>
                            <Suspense fallback="Loading reader…">
                              <Reader
                                key={sec}
                                book={book}
                                range={range}
                                page={currentPage}
                                go={(n) =>
                                  patch({
                                    pages: {
                                      ...p.pages,
                                      [sec]: within(range, n),
                                    },
                                  })
                                }
                              />
                            </Suspense>
                            <details className="readNotes">
                              <summary>
                                Reading notes
                                {p.notes["reading/" + sec]
                                  ? " · Saved on this device"
                                  : ""}
                              </summary>
                              <textarea
                                aria-label={"Reading notes for " + sec}
                                placeholder="Write down a definition or idea to revisit…"
                                value={p.notes["reading/" + sec] ?? ""}
                                onChange={(e) =>
                                  patch({
                                    notes: {
                                      ...p.notes,
                                      ["reading/" + sec]: e.target.value,
                                    },
                                  })
                                }
                              />
                            </details>
                            <div className="flex gap-2 flex-wrap mt-4">
                              <button
                                className="primary"
                                onClick={() => toggle("read", sec)}
                              >
                                {p.read.includes(sec)
                                  ? "Read · Undo"
                                  : "Mark as read"}
                              </button>
                              {!optional && (
                                <button onClick={() => stage(2)}>
                                  Practice this section
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </>
                ) : sourcePage && source ? (
                  <>
                    <button onClick={() => preview(undefined)}>
                      Back to exercises
                    </button>
                    <Suspense fallback="Opening source page…">
                      <Reader
                        key={"source-" + sourcePage.page}
                        book={source}
                        page={sourcePage.page}
                        range={fullPage(sourcePage.page)}
                        go={() => {}}
                      />
                    </Suspense>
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
                        Read this section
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
                          <button
                            onClick={() => {
                              preview({ page: q.page, key: false });
                              window.scrollTo(0, 0);
                            }}
                          >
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
                                onClick={() => {
                                  preview({
                                    page: a.page,
                                    key: !!key?.index.answers[id],
                                  });
                                  window.scrollTo(0, 0);
                                }}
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
                          Read § {refs[refs.indexOf(sec) + 1]}
                        </button>
                      ) : (
                        units[index + 1] && (
                          <button
                            className="primary"
                            onClick={() => open(units[index + 1][0])}
                          >
                            Next unit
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
              PDFs stay in this browser. Clearing site data removes files and
              local progress.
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

            {book && (
              <>
                {[book.index.sections, book.index.review].map((group, i) => (
                  <section key={i} className="librarySections">
                    <h3>
                      {i ? "Optional chapter material" : "Browse sections"}
                    </h3>
                    {Object.keys(group)
                      .sort((a, b) =>
                        a.localeCompare(b, "en", { numeric: true }),
                      )
                      .map((s) => {
                        const r = book.corrections?.[s] ?? book.ranges?.[s];
                        return (
                          <button key={s} onClick={() => read(s)}>
                            <BookOpen />
                            <span>{sectionLabel(s)}</span>
                            <span className="sub">
                              {r
                                ? r.first === r.last
                                  ? "p. " + r.first
                                  : "pp. " + r.first + "–" + r.last
                                : "Set pages"}
                            </span>
                          </button>
                        );
                      })}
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
