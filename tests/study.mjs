import test from "node:test";
import assert from "node:assert/strict";
import { units, videos } from "../src/course.ts";
import { indexPages, verify } from "../src/parser.ts";
test("release order, IDs and consecutive groups", () => {
  assert.equal(units.length, 44);
  assert.equal(new Set(videos.map((v) => v.id)).size, 85);
  assert.deepEqual(
    units.flat().map((v) => v.number),
    Array.from({ length: 85 }, (_, i) => i + 1),
  );
  assert.ok(videos.every((v) => /^[\w-]{11}$/.test(v.id)));
  assert.equal(units[0][0].section, "");
  assert.equal(units[1].length, 4);
  assert.equal(units.at(-1)[0].section, "");
});
test("identity evidence", () => {
  const s = "Discrete Mathematics and Its Applications Rosen Sets";
  assert.ok(verify(s + " Eighth Edition"));
  assert.ok(!verify(s + " Seventh Edition"));
});
test("separate review, section boundaries and odd keys", () => {
  const i = indexPages([
    ["2.1 Sets", "2.1.1 Detail", "Exercises", "1. first"],
    [
      "2.1 Sets",
      "continued",
      "2. second",
      "2.2",
      "Set operations",
      "Exercises",
      "1. third",
      "Review Questions",
      "3. ignored",
    ],
    [
      "Answers to Odd-Numbered Exercises",
      "Section 2.1",
      "1. yes 2. no 3. true",
    ],
  ]);
  assert.equal(i.questions["2.1/1"].text, "first continued");
  assert.equal(i.questions["2.2/1"].text, "third");
  assert.equal(Object.keys(i.questions).length, 3);
  assert.equal(i.answers["2.1/3"].text, "true");
  assert.equal(i.answers["2.1/2"], undefined);
  assert.equal(i.review["2 · Review Questions"], 2);
});
test("contents, section 9.4 and inline answer headings", () => {
  const i = indexPages([
    ["Contents", "9.4 Relations", "Answers to Odd-Numbered Exercises"],
    ["9.4 Relations", "1. example", "2. example"],
    ["Answers to Odd-Numbered Exercises", "Section 9.4 1. sample"],
  ]);
  assert.equal(i.sections["9.4"], 2);
  assert.equal(i.questions["9.4/2"].page, 2);
  assert.equal(i.answers["9.4/1"].text, "sample");
});

import { readingOrder } from "../src/layout.ts";
test("two columns terminate at the next major heading", () => {
  const span = (x, y, str) => ({
    str,
    transform: [1, 0, 0, 1, x, y],
    width: 80,
    height: 11,
    hasEOL: true,
  });
  const page = readingOrder(
    [
      span(50, 680, "2.1 Sets"),
      span(50, 640, "Exercises"),
      span(50, 600, "1. Left"),
      span(330, 600, "right continuation"),
      span(50, 570, "**2. Across"),
      span(330, 570, "3. Next"),
      span(50, 500, "2.2 Operations"),
      span(50, 470, "Not a question"),
    ],
    600,
  );
  const i = indexPages([page]);
  assert.equal(i.questions["2.1/2"].text, "Across right continuation");
  assert.equal(i.questions["2.1/3"].text, "Next");
});
test("label-only questions, repeated headings and chapter stops", () => {
  const i = indexPages([
    ["11.2", "E x e r c i s e s", "★ 27."],
    [
      "11.2 Trees",
      "Exercises",
      "diagram",
      "28. text",
      "Chapter 12",
      "1. ignored",
    ],
  ]);
  assert.equal(i.questions["11.2/27"].text, "diagram");
  assert.equal(i.questions["11.2/28"].text, "text");
  assert.equal(Object.keys(i.questions).length, 2);
});

import { Boundaries, bounds, within } from "../src/ranges.ts";
import { sectionVideos, connection } from "../src/course.ts";
function row(str, baseline, size = 12, x = 60) {
  return {
    str,
    height: size,
    width: 90,
    transform: [size, 0, 0, size, x, 800 - baseline],
    hasEOL: true,
  };
}
function addPage(reader, n, ...rows) {
  reader.add(
    n,
    rows,
    [0, 0, 600, 800],
    rows.map((s) => s.str),
  );
}
test("prefer the section banner and clip both shared pages, including stale positions", () => {
  const b = new Boundaries({ 2.1: 143 });
  addPage(b, 8, row("Contents", 80), row("2.1 Sets", 200));
  addPage(b, 143, row("2.1 Sets", 120, 10));
  addPage(
    b,
    144,
    row("prior content", 60),
    row("2.1", 240, 24),
    row("Sets", 240, 22, 120),
  );
  addPage(b, 145, row("2.1 Sets", 32, 9), row("2.1.1 Detail", 140, 16));
  addPage(
    b,
    146,
    row("last line", 160),
    row("Exercises", 420, 16),
    row("1. example", 470),
  );
  addPage(b, 147, row("2.2 Set Operations", 100, 24));
  const range = b.finish({ "2.1/1": { page: 146 } }, {}).ranges["2.1"];
  assert.equal(range.first, 144);
  assert.equal(range.last, 146);
  assert.equal(within(range, 145), 145);
  for (const n of [1, 143, 147, 999, 145.5, NaN]) {
    assert.equal(within(range, n), 144);
    assert.throws(() => bounds(range, n));
  }
  assert.ok(bounds(range, 144)[0] > 0.2);
  assert.ok(bounds(range, 146)[1] < 0.55);
  assert.deepEqual(bounds(range, 145), [0, 1]);
});
test("start-of-page boundary excludes the new page, different offsets and no unrestricted fallback", () => {
  const b = new Boundaries();
  addPage(b, 7, row("2.1 Sets", 125, 24));
  addPage(b, 10, row("2.1 Sets", 25, 9), row("2.2 Set Operations", 120, 24));
  const { ranges } = b.finish({}, {});
  assert.equal(ranges["2.1"].first, 7);
  assert.equal(ranges["2.1"].last, 9);
  assert.equal(ranges["2.2"], undefined);
});
test("an exercise label can share the reading page without an Exercises banner", () => {
  const b = new Boundaries();
  addPage(
    b,
    10,
    row("9.4", 80, 24),
    row("text", 240),
    row("1. first problem", 450),
  );
  const { ranges } = b.finish({ "9.4/1": { page: 10 } }, {});
  assert.ok(ranges["9.4"].bottom < 0.6);
});
test("adjacent sections on a single page stay independent, and bookmarks can supply missing starts", () => {
  const b = new Boundaries({ 1.8: 40 });
  addPage(
    b,
    42,
    row("2.1 Sets", 90, 24),
    row("first section body", 250),
    row("2.2 Set Operations", 440, 24),
    row("Exercises", 680, 16),
  );
  const { ranges } = b.finish({}, {});
  assert.equal(ranges["1.8"].last, 41);
  assert.ok(ranges["2.1"].bottom < 0.55);
  assert.ok(ranges["2.2"].top > 0.48);
  assert.ok(ranges["2.2"].bottom < 0.85);
});
test("reverse lookup separates main lectures, direct uses and background across units", () => {
  const find = (kind) =>
    sectionVideos("2.1")
      .filter((v) => connection(v, "2.1") === kind)
      .map((v) => v.number);
  assert.deepEqual(find("Primary"), [2, 3, 4, 5, 50]);
  assert.deepEqual(find("Direct"), [51, 55, 56]);
  assert.deepEqual(find("Background"), [6, 8, 25]);
  assert.equal(connection(videos[77], "7.2"), "Background");
  assert.equal(connection(videos[77], "10.1"), "Primary");
  assert.equal(sectionVideos("99.1").length, 0);
});
