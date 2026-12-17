import { test } from "node:test";
import assert from "node:assert/strict";
import { fit, identify, positions, Tracker, ticks } from "../src/guide.ts";
const map = { x: 20, y: 5, w: 430, h: 140 };
function fixture(pattern, unit = 1.7, x = 235, y = 36) {
  return positions({ pattern, unit, origin: { x, y } }).map((p, i) => ({
    ...p,
    x: Math.round(p.x) + (i % 2),
    y: Math.round(p.y),
    size: Math.max(3, Math.round(unit * 4)),
    score: 90,
  }));
}
for (const type of ["A", "B"]) {
  test(
    type + " recognizes translated and scaled layouts with small jitter",
    () => {
      for (const unit of [0.8, 1.5, 2.4, 3.3]) {
        const marks = fixture(type, unit, unit * 120, unit * 42);
        const solution = fit(marks);
        assert.equal(solution.pattern, type);
        assert.deepEqual(
          identify(solution, marks),
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        );
      }
    },
  );
  test(
    type + " holds last stable reading and tracks a single gate after resize",
    () => {
      const tracker = new Tracker();
      const frame = fixture(type);
      const read = (points, w = 1280, h = 720) =>
        tracker.read(points, map, w, h, true);
      for (let i = 0; i < 3; i++) read(frame);
      assert.equal(read([]).ids.length, 10);
      const last = frame.slice(-1);
      for (let i = 0; i < 3; i++) read(last);
      assert.deepEqual(read(last).ids, [9]);
      const scaled = last.map((p) => ({ ...p, x: p.x * 1.5, y: p.y * 1.5 }));
      for (let i = 0; i < 3; i++) read(scaled, 1920, 1080);
      assert.deepEqual(read(scaled, 1920, 1080).ids, [9]);
      for (let i = 0; i < 8; i++) read([], 1920, 1080);
      assert.equal(tracker.lock, undefined);
      assert.equal(read(last).pattern, undefined);
    },
  );
}
test("cold start with insufficient markers and false clusters", () => {
  assert.equal(fit(fixture("A").slice(0, 4)), undefined);
  assert.equal(
    fit(Array.from({ length: 10 }, (_, i) => ({ x: i * 15, y: 0, size: 6 }))),
    undefined,
  );
  assert.equal(ticks.A[5], null);
});
