import { videos, type Progress } from "./course.ts";
import builtIn from "./deck.json" with { type: "json" };

type Rating = {
  due: number;
  interval: number;
  ease: number;
  reps: number;
  reviews: number;
  lapses: number;
};
type Reviews = Record<string, Rating>;
type MathIds = Pick<Progress, "watched" | "saved" | "read" | "solved">;
export type Snapshot = MathIds & {
  odin: string[];
  blocks: string[];
  python: number;
  javascript: number;
  rust: number;
  algorithms: number;
  reviews: Reviews;
};

const videoIds = new Set(videos.map((v) => v.id));
const numbered = /^(?:[1-9]|1[0-3])\.[1-9]\d?$/;
const question = /^(?:[1-9]|1[0-3])\.[1-9]\d?\/[1-9]\d{0,2}$/;
const daily =
  /^\d{4}-\d{2}-\d{2}-(?:math|odin|python|jsden|rust|srs|code|notes)$/;
function integer(n: number, max = 1000000) {
  if (!Number.isSafeInteger(n) || n < 0 || n > max)
    throw Error("Invalid progress count");
  return n;
}
function ids(list: string[], check: (id: string) => boolean) {
  if (
    !Array.isArray(list) ||
    list.some((id) => typeof id !== "string" || !check(id))
  )
    throw Error("Invalid study ID");
  return [...new Set(list)];
}

// Rebuild the wire format from known fields on BOTH sides of the request.
// No free text, file data, page indexes or user-defined cards cross this boundary.
export function snapshot(data: Snapshot): Snapshot {
  const reviews: Reviews = {};
  for (const id of builtIn) {
    const r = data.reviews[id];
    if (!r) continue;
    if (!Number.isFinite(r.ease) || r.ease < 1 || r.ease > 100)
      throw Error("Invalid rating");
    reviews[id] = {
      reviews: integer(r.reviews),
      reps: integer(r.reps),
      lapses: integer(r.lapses ?? 0),
      ease: r.ease,
      due: integer(r.due, Number.MAX_SAFE_INTEGER),
      interval: integer(r.interval, 100000000),
    };
  }
  return {
    watched: ids(data.watched, (id) => videoIds.has(id)),
    saved: ids(data.saved, (id) => videoIds.has(id)),
    read: ids(data.read, (id) => numbered.test(id)),
    solved: ids(data.solved, (id) => question.test(id)),
    odin: ids(data.odin, (id) => /^\d{1,3}$/.test(id)),
    blocks: ids(data.blocks, (id) => daily.test(id)),
    python: integer(data.python, 1000),
    javascript: integer(data.javascript, 1000),
    rust: integer(data.rust, 1000),
    algorithms: integer(data.algorithms),
    reviews,
  };
}

export function merge(a: Snapshot, b: Snapshot): Snapshot {
  const reviews = { ...a.reviews };
  for (const [id, r] of Object.entries(b.reviews)) {
    const prev = reviews[id];
    if (
      !prev ||
      r.reviews > prev.reviews ||
      (r.reviews === prev.reviews && r.due > prev.due)
    )
      reviews[id] = r;
  }
  return snapshot({
    watched: [...a.watched, ...b.watched],
    saved: [...a.saved, ...b.saved],
    read: [...a.read, ...b.read],
    solved: [...a.solved, ...b.solved],
    odin: [...a.odin, ...b.odin],
    blocks: [...a.blocks, ...b.blocks],
    python: Math.max(a.python, b.python),
    javascript: Math.max(a.javascript, b.javascript),
    rust: Math.max(a.rust, b.rust),
    algorithms: Math.max(a.algorithms, b.algorithms),
    reviews,
  });
}

const prefix = "interview-helper-";
const get = (key: string) =>
  JSON.parse(localStorage.getItem(prefix + key) ?? "{}");
const count = (key: string) => Number(localStorage.getItem(prefix + key) ?? 0);
const put = (key: string, value: unknown) =>
  localStorage.setItem(prefix + key, JSON.stringify(value));
const flags = (obj: Record<string, boolean>) =>
  Object.keys(obj).filter((key) => obj[key]);
const done = (keys: string[]) =>
  Object.fromEntries(keys.map((key) => [key, true]));
export function device(p: Progress) {
  return snapshot({
    watched: p.watched,
    saved: p.saved,
    read: p.read.filter((id) => numbered.test(id)),
    solved: p.solved,
    odin: flags(get("odin-v2").done ?? {}),
    blocks: flags(get("odin-blocks-v1")).filter((id) => daily.test(id)),
    python: get("cs50p-v1").index ?? 0,
    javascript: get("extra-tracks-v1").jsden ?? 0,
    rust: count("rust-v1"),
    algorithms: count("code-next-v1"),
    reviews: get("srs-v1"),
  });
}
export function applyInterview(s: Snapshot) {
  const odin = get("odin-v2");
  put("odin-v2", {
    notes: {},
    ...odin,
    done: { ...odin.done, ...done(s.odin) },
  });
  put("odin-blocks-v1", { ...get("odin-blocks-v1"), ...done(s.blocks) });
  put("cs50p-v1", { ...get("cs50p-v1"), index: s.python });
  put("extra-tracks-v1", {
    notes: {},
    python: 0,
    ...get("extra-tracks-v1"),
    jsden: s.javascript,
  });
  put("rust-v1", s.rust);
  put("code-next-v1", s.algorithms);
  put("srs-v1", { ...get("srs-v1"), ...s.reviews });
}
export function applyMath(p: Progress, s: Snapshot): Progress {
  const combined = merge(device(p), s);
  return {
    ...p,
    watched: combined.watched,
    saved: combined.saved,
    read: [...new Set([...p.read, ...combined.read])],
    solved: combined.solved,
  };
}
export function dayKey(date = new Date()) {
  return (
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-") + "-math"
  );
}
export function finishMath(title: string) {
  const key = dayKey();
  put("completion-titles-v1", { ...get("completion-titles-v1"), [key]: title });
  put("odin-blocks-v1", { ...get("odin-blocks-v1"), [key]: true });
}
