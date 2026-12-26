import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { progress } from "../worker/progress.js";
import {
  snapshot,
  merge,
  device,
  applyInterview,
  applyMath,
  finishMath,
  dayKey,
} from "../src/sync.ts";
import { initial, videos } from "../src/course.ts";
import {
  problems,
  rustLessons,
} from "../public/interview/assets/practice-data.js";
import deck from "../src/deck.json" with { type: "json" };

const first = videos[0].id,
  second = videos[1].id;
const rating = {
  reviews: 2,
  ease: 2.5,
  due: 10000,
  reps: 2,
  lapses: 0,
  interval: 5,
};
const sample = {
  watched: [first],
  saved: [second],
  read: ["2.1"],
  solved: ["2.1/2"],
  odin: ["1"],
  blocks: ["2026-12-24-code"],
  python: 3,
  javascript: 9,
  rust: 1,
  algorithms: 2,
  reviews: { [deck[0]]: rating },
};
const local = {
  ...initial,
  ...sample,
  notes: { "2.1/2": "secret" },
  pages: { 2.1: 145 },
  file: "secret",
};
test("only allowlisted progress leaves the browser, never text or personal cards", () => {
  const wire = snapshot({
    ...local,
    reviews: { [deck[0]]: { ...rating, note: "secret" }, custom: "secret" },
  });
  assert.deepEqual(wire, sample);
  assert.throws(() => snapshot({ ...sample, read: ["2.1 secret"] }));
  assert.throws(() => snapshot({ ...sample, watched: ["wrong"] }));
  assert.throws(() => snapshot({ ...sample, blocks: ["secret"] }));
  assert.throws(() => snapshot({ ...sample, solved: ["2.1/3 secret"] }));
  assert.throws(() => snapshot({ ...sample, python: -3 }));
});
test("sync is idempotent and preserves local notes, cards, page choices and answers", () => {
  const storage = new Map();
  globalThis.localStorage = {
    setItem: (key, value) => storage.set(key, value),
    getItem: (key) => storage.get(key) ?? null,
  };
  const key = "interview-helper-extra-tracks-v1";
  storage.set(key, JSON.stringify({ notes: { test: "secret" }, jsden: 0 }));
  storage.set(
    "interview-helper-srs-v1",
    JSON.stringify({ "custom-1": { ...rating, question: "secret" } }),
  );
  const combined = merge(device({ ...local, watched: [second] }), sample);
  assert.deepEqual(merge(combined, sample), combined);
  assert.deepEqual(combined.watched, [second, first]);
  assert.equal(JSON.stringify(combined).includes("secret"), false);
  applyInterview(combined);
  const updated = applyMath(local, combined);
  assert.equal(updated.notes["2.1/2"], "secret");
  assert.equal(updated.pages["2.1"], 145);
  assert.equal(JSON.parse(storage.get(key)).notes.test, "secret");
  assert.equal(
    JSON.parse(storage.get("interview-helper-srs-v1"))["custom-1"].question,
    "secret",
  );
  assert.equal(device(updated).javascript, 9);
  finishMath("Sets");
  assert.ok(device(updated).blocks.includes(dayKey()));
  assert.ok(!JSON.stringify(device(updated)).includes("Sets"));
});
test("interview practice and review identifiers remain aligned", () => {
  const bank = readFileSync("public/interview/assets/dashboard.js", "utf8");
  assert.deepEqual(
    Array.from(bank.matchAll(/\bcard\(\s*"([^"]+)",/g), (m) => m[1]),
    deck,
  );
  assert.equal(new Set(deck).size, 51);
  assert.equal(rustLessons.length, 4);
  assert.equal(problems.length, 27);
  for (const problem of problems) assert.ok(problem.tests.length);
});
test("SQL migration, account isolation, origin checks, stale writes and deletion", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("drizzle/0000_progress.sql", "utf8"));
  // Execute the production statements through a D1-shaped adapter to SQLite.
  const binding = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => stmt.get(...args),
            run: () => ({ meta: stmt.run(...args) }),
          };
        },
      };
    },
  };
  const invoke = (
    user,
    method = "GET",
    revision = null,
    body = local,
    origin = "https://study.test",
  ) =>
    progress(
      new Request("https://study.test/api/progress", {
        method,
        headers: {
          "oai-authenticated-user-id": user,
          "Content-Type": "application/json",
          origin,
        },
        body:
          method === "GET"
            ? undefined
            : JSON.stringify({ progress: body, revision }),
      }),
      binding,
    );
  assert.equal((await invoke("")).status, 401);
  assert.equal(
    (await invoke("a", "PUT", null, local, "https://wrong.test")).status,
    403,
  );
  assert.equal((await invoke("a", "PUT", null, {})).status, 400);
  const record = await (await invoke("a", "PUT")).json();
  assert.deepEqual(record.progress, sample);
  assert.equal((await invoke("a", "PUT")).status, 409);
  assert.equal((await (await invoke("b")).json()).progress, null);
  assert.equal((await invoke("b", "DELETE", record.revision)).status, 409);
  assert.deepEqual(await (await invoke("a")).json(), record);
  const revised = await (
    await invoke("a", "PUT", record.revision, { ...sample, python: 4 })
  ).json();
  assert.equal(revised.progress.python, 4);
  assert.equal((await invoke("a", "PUT", record.revision)).status, 409);
  assert.equal((await invoke("a", "DELETE", record.revision)).status, 409);
  assert.equal((await invoke("a", "DELETE", revised.revision)).status, 200);
  assert.equal((await (await invoke("a")).json()).progress, null);
  db.close();
});
