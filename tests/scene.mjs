// Derived stress test, excluded from held-out metrics. Uses local screenshots only.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const browser = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5173/");
  const results = await page.evaluate(
    async (urls) => {
      const { analyze } = await import("/src/cv.ts");
      const { Tracker } = await import("/src/guide.ts");
      const images = await Promise.all(
        urls.map(async (url) => {
          const img = new Image();
          img.src = url;
          await img.decode();
          return img;
        }),
      );
      const c = document.createElement("canvas"),
        ctx = c.getContext("2d", { willReadFrequently: true });
      const track = new Tracker(),
        observations = [];
      for (const [w, h, scale, x, y] of [
        [1280, 720, 1, 18, 24],
        [1920, 1080, 1.5, 27, 36],
        [1366, 768, 1, 405, 98],
        [1600, 900, 0.8, 300, 20],
      ]) {
        c.width = w;
        c.height = h;
        for (let t = 0; t < 15; t++) {
          ctx.drawImage(images[(t % 2) + 1], -t * 7, 0, w + 110, h);
          ctx.drawImage(images[0], x, y, 432 * scale, 188 * scale);
          const f = ctx.getImageData(0, 0, w, h);
          const { targets, roi } = analyze(f, track.crop(w, h));
          const r = track.read(targets, roi, w, h, true);
          if (t === 14) observations.push([w, h, r.pattern, r.ids.length]);
        }
      }
      return observations;
    },
    ["hold21", "hold22", "hold23"].map(
      (n) =>
        "data:image/png;base64," +
        readFileSync(join(process.argv[2], n + ".png")).toString("base64"),
    ),
  );
  console.log(results);
  assert.ok(results.every(([, , type, count]) => type === "B" && count === 10));
} finally {
  await browser.close();
}
