// Local fixture only. Retain one through four gates, starting a fresh capture each time.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const tiny = process.argv[3] === "play";
const b = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: [
    "--auto-select-tab-capture-source-by-title=Sparse Fixture",
    "--enable-usermedia-screen-capturing",
  ],
});
try {
  const ctx = await b.newContext({ viewport: { width: 800, height: 600 } });
  const src = await ctx.newPage();
  await src.setContent(
    "<title>Sparse Fixture</title><style>body{margin:0}</style><canvas width=800 height=600></canvas>",
  );
  await src.evaluate(
    async (data) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const c = document.querySelector("canvas").getContext("2d");
      c.fillRect(0, 0, 800, 600);
      c.drawImage(img, 30, 45);
    },
    "data:image/png;base64," +
      readFileSync(
        join(process.argv[2], tiny ? "play.png" : "hold21.png"),
      ).toString("base64"),
  );
  const page = await ctx.newPage();
  const url = process.env.PUBLIC_URL || "http://127.0.0.1:5173/";
  const check = async (n) => {
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll(".target").length === n &&
        document
          .querySelector(".count")
          .innerText.trim()
          .startsWith(n + " "),
      n,
      { timeout: 5000 },
    );
    const slots = (await page.locator(".target").allInnerTexts()).sort();
    assert.deepEqual(
      slots,
      (tiny ? ["10", "05", "07", "09"] : ["10", "05", "04", "09"])
        .slice(4 - n)
        .sort(),
    );
    console.log(n, slots);
  };
  const erase = (coords) =>
    src.evaluate(
      (coords) => {
        const c = document.querySelector("canvas").getContext("2d");
        for (const [x, y, r] of coords)
          c.fillRect(30 + x - r, 45 + y - r, r * 2, r * 2);
      },
      coords.map((p) => [...p, tiny ? 3 : 7]),
    );
  await erase(
    tiny
      ? [
          [99, 18],
          [116, 20],
        ]
      : [
          [231, 84],
          [270, 88],
          [276, 137],
          [293, 99],
          [321, 114],
          [377, 111],
        ],
  );
  for (const [i, p] of (tiny
    ? [
        [173, 44],
        [170, 18],
        [164, 30],
        [149, 38],
      ]
    : [
        [399, 144],
        [394, 84],
        [332, 88],
        [343, 129],
      ]
  ).entries()) {
    await page.goto(url);
    const bytes = Buffer.from(
      await src.evaluate(
        () => document.querySelector("canvas").toDataURL().split(",")[1],
      ),
      "base64",
    );
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "map.png", mimeType: "image/png", buffer: bytes });
    await check(4 - i);
    await page.reload();
    await page.getByRole("button", { name: "화면 공유" }).click();
    await check(4 - i);
    await erase([p]);
    if (i < 3) await check(3 - i);
    await page.getByRole("button", { name: "공유 종료" }).click();
  }
} finally {
  await b.close();
}
