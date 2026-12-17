import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const b = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:5173/");
  for (const [name, side] of Array.from({ length: 38 }, (_, i) => [
    "sframe" + (50 + i),
  ])) {
    const r = await p.evaluate(
      async ([src, side]) => {
        const { detect, compare } = await import("/src/sight.ts");
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width / (side == null ? 1 : 2);
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, -(side || 0) * c.width, 0);
        const s = detect(ctx.getImageData(0, 0, c.width, c.height));
        return [s, compare(s, "6-1"), compare(s, "5-3.5")];
      },
      [
        "data:image/png;base64," +
          readFileSync(join(process.argv[2], name + ".png")).toString("base64"),
        side,
      ],
    );
    console.log(name, r[0].direction, r[0].quality, r[1], r[2]);
  }
} finally {
  await b.close();
}
