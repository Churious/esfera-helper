import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, gauge, aim } from "../src/cv.ts";
function frame(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  function dot(x, y, r, color = [245, 35, 53]) {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        if (i * i + j * j <= r * r)
          data.set([...color, 255], 4 * ((y + i) * width + x + j));
  }
  return { data, width, height, dot };
}
for (const [w, h, s] of [
  [800, 600, 1],
  [1366, 768, 2],
  [1920, 1080, 3],
  [2560, 1440, 4],
]) {
  test("synthetic shifted map " + w, () => {
    const f = frame(w, h);
    for (let i = 0; i < 10; i++)
      f.dot(210 + (i % 5) * 28 * s, 130 + Math.floor(i / 5) * 32 * s, 3 * s);
    f.dot(143, 151, 3 * s, [255, 220, 20]);
    f.dot(w - 20, h - 20, 5);
    const result = analyze(f);
    assert.equal(result.targets.length, 10);
    assert.equal(result.player.x, 143.5);
    assert.ok(result.targets.every((m) => m.x < w - 20));
  });
}
test("empty or isolated marker needs manual ROI", () => {
  const f = frame(500, 300);
  assert.equal(analyze(f).roi, undefined);
  f.dot(25, 50, 4);
  f.dot(300, 110, 3);
  assert.equal(analyze(f).targets.length, 0);
  assert.equal(analyze(f, { x: 0, y: 0, w: 100, h: 100 }).targets.length, 1);
});
test("partial gauge and no sight", () => {
  const f = frame(100, 20),
    b = { x: 0, y: 0, w: 100, h: 20 };
  for (let i = 0; i < 1000; i++)
    f.data.set([0, 200, 220, 255], (Math.floor(i / 50) * 100 + (i % 50)) * 4);
  assert.equal(gauge(f, b), 50);
  assert.equal(aim(f, b).direction, undefined);
});
test("orange quadrant and white diagonal", () => {
  const f = frame(101, 101);
  for (let i = 0; i < 101 * 101; i++) f.data.set([255, 158, 5, 255], 4 * i);
  for (let i = 0; i < 101; i++) f.dot(i, 100 - i, 0, [255, 255, 255]);
  const reading = aim(f, { x: 0, y: 0, w: 101, h: 101 });
  assert.equal(reading.mode, "일반탄 추정");
  assert.equal(reading.direction, 45);
});
