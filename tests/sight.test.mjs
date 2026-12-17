import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  unknown,
  Stabilizer,
  reference,
  detect,
} from "../src/sight.ts";
const sight = { mode: "일반 포탄", direction: reference("3-1"), quality: 0.91 };
test("compare requires sufficient evidence and correct mode", () => {
  assert.equal(compare(sight, "3-1"), "조준 일치");
  assert.equal(compare(sight, "6-1"), "조준 불일치");
  assert.equal(
    compare({ ...sight, mode: "슈퍼 포탄" }, "3-1"),
    "발사 모드 불일치",
  );
  for (const quality of [0, 0.3, 0.8])
    assert.equal(compare({ ...sight, quality }, "3-1"), unknown);
  assert.equal(
    compare({ ...sight, direction: sight.direction + 1.4 }, "3-1"),
    unknown,
  );
  assert.equal(compare({ ...sight, direction: undefined }, "3-1"), unknown);
  assert.equal(compare(sight, null), unknown);
});
test("no stale match after occlusion, changing direction or lost mode", () => {
  const filter = new Stabilizer();
  for (let i = 0; i < 2; i++)
    assert.equal(compare(filter.read(sight), "3-1"), unknown);
  assert.equal(compare(filter.read(sight), "3-1"), "조준 일치");
  assert.equal(compare(filter.read({ quality: 0 }), "3-1"), unknown);
  assert.equal(compare(filter.read(sight), "3-1"), unknown);
  assert.equal(
    compare(filter.read({ ...sight, direction: 2 }), "3-1"),
    unknown,
  );
});
test("empty frame never supplies mode, angle or resource", () => {
  assert.deepEqual(
    detect({
      width: 512,
      height: 288,
      data: new Uint8ClampedArray(512 * 288 * 4),
    }),
    { quality: 0 },
  );
});
