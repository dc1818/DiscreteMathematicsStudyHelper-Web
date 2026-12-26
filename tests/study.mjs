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
