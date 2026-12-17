import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const b = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:5173/");
  for (const [name, side] of [
    ["sframe50"],
    ["hold22"],
    ["hold24"],
    ["play"],
    ["play2"],
    ["sea3"],
    ["sea"],
    ["modes", 0],
    ["modes", 1],
    ["hold21"],
    ["esref2"],
  ]) {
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
        return [s, compare(s, "4-1"), compare(s, "6-3")];
      },
      [
        "data:image/png;base64," +
          readFileSync(join(process.argv[2], name + ".png")).toString("base64"),
        side,
      ],
    );
    if (name === "sframe50") assert.equal(r[2], "조준 일치");
    if (name === "play" || name === "play2") assert.equal(r[1], "조준 불일치");
    if (name === "modes" && side === 1) assert.equal(r[1], "발사 모드 불일치");
    if (name === "hold21" || name === "esref2")
      assert.equal(r[1], "조준 상태 인식 불가");
    if (name === "hold22") assert.equal(r[0].charge, 10);
    if (name === "sea3") assert.ok(Math.abs(r[0].charge - 70) <= 2);
    console.log(name, JSON.stringify(r));
  }
} finally {
  await b.close();
}
