import { test } from "node:test";
import assert from "node:assert/strict";
import { anchored, sparseMap } from "../src/sparse.ts";
import { Tracker, identify } from "../src/guide.ts";
const roi = { x: 0, y: 32, w: 160, h: 116 };
const marks = [
  [60, 51],
  [73, 96],
  [129, 47],
  [134, 113],
].map(([x, y]) => ({ x, y, size: 7, score: 95 }));
test("cropped map with one to four surviving gates", () => {
  const width = 412,
    height = 200,
    data = new Uint8ClampedArray(width * height * 4);
  const f = { width, height, data };
  assert.equal(sparseMap(f, marks), undefined);
  for (let y = 32; y <= 147; y++)
    for (let x = 0; x <= 159; x++)
      if (y === 32 || y === 147 || x === 159)
        data.fill(210, 4 * (y * width + x), 4 * (y * width + x + 1));
  for (let mask = 1; mask < 16; mask++) {
    const keep = (_, i) => mask & (1 << i);
    const result = sparseMap(f, marks.filter(keep));
    assert.equal(result.targets.length, marks.filter(keep).length);
    if (result.layout) {
      assert.equal(result.layout.pattern, "B");
      assert.deepEqual(
        identify(result.layout, result.targets),
        [3, 8, 4, 9].filter(keep).sort(),
      );
    }
  }
});
test("ambiguous single gate stays visible without assigning a tick", () => {
  const a = anchored(roi, [marks[3]]);
  assert.equal(a.layout, undefined);
  const t = new Tracker();
  for (let i = 0; i < 3; i++)
    t.read(a.targets, roi, 412, 200, true, a.layout, true);
  assert.equal(t.last.pattern, undefined);
  assert.equal(t.last.unassigned.length, 1);
});
test("stray red objects do not reset the last remaining gate", () => {
  const t = new Tracker();
  const a = anchored(roi, marks);
  t.read(marks, roi, 412, 200, true, a.layout);
  const noise = Array.from({ length: 5 }, (_, i) => ({
    ...marks[0],
    x: i * 15,
    y: 140,
  }));
  for (let i = 0; i < 3; i++) t.read([marks[1], ...noise], roi, 412, 200, true);
  assert.deepEqual(t.last.ids, [8]);
});
