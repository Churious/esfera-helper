import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
// Source-separated fixtures. Only annotation metadata is distributed.
const labels = {
  hold21: [
    [231, 84],
    [270, 88],
    [276, 137],
    [293, 99],
    [321, 114],
    [332, 88],
    [343, 129],
    [377, 111],
    [394, 84],
    [399, 144],
  ],
  hold25: [
    [60, 51],
    [73, 96],
    [129, 47],
    [134, 113],
  ],
  sea3: [
    [142, 27],
    [164, 29],
    [168, 57],
    [178, 36],
    [194, 44],
    [200, 29],
    [206, 53],
    [225, 43],
    [235, 27],
    [238, 61],
  ],
  hold22: [],
  hold23: [],
  hold26: [],
  sea: [],
};
let hits = 0,
  total = 0,
  raw = 0,
  displayed = 0;
const browser = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5173/");
  for (const name of process.argv.length > 3
    ? process.argv.slice(3)
    : Object.keys(labels)) {
    const bytes = readFileSync(join(process.argv[2], name + ".png"));
    const result = await page.evaluate(
      async (src) => {
        const { analyze } = await import("/src/cv.ts");
        const { sparseMap } = await import("/src/sparse.ts");
        const { fit, identify } = await import("/src/guide.ts");
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const frame = ctx.getImageData(0, 0, c.width, c.height);
        const raw = analyze(frame);
        const sparse = !fit(raw.targets)
          ? sparseMap(frame, raw.red)
          : undefined;
        const targets = sparse?.targets ?? raw.targets;
        const layout = sparse?.layout ?? fit(targets);
        return [
          targets.map((p) => [p.x, p.y]),
          layout?.pattern,
          layout && identify(layout, targets),
        ];
      },
      "data:image/png;base64," + bytes.toString("base64"),
    );
    if (labels[name]) {
      const [marks, pattern, ids] = result;
      total += labels[name].length;
      raw += marks.length;
      const matched = labels[name].filter(([x, y]) =>
        marks.some(([u, v]) => Math.hypot(x - u, y - v) <= 3),
      ).length;
      hits += matched;
      displayed += ids?.length ?? 0;
      assert.equal(matched, labels[name].length);
      assert.equal(pattern ?? null, labels[name].length > 0 ? "B" : null);
      await page
        .locator("input[type=file]")
        .setInputFiles(join(process.argv[2], name + ".png"));
      await page.waitForTimeout(500);
      assert.equal(await page.locator(".target").count(), ids?.length ?? 0);
    }
    console.log(
      name,
      createHash("sha256").update(bytes).digest("hex").slice(0, 12),
      JSON.stringify(result),
    );
  }
  console.log({ hits, total, raw, displayed });
} finally {
  await browser.close();
}
