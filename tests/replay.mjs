import { chromium } from "playwright";
import fs from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: [
    "--auto-select-tab-capture-source-by-title=Esfera Motion Check",
    "--enable-usermedia-screen-capturing",
  ],
});
try {
  const ctx = await b.newContext({ viewport: { width: 601, height: 337 } });
  const src = await ctx.newPage();
  await src.setContent(
    "<title>Esfera Motion Check</title><style>body{margin:0}</style><canvas width=601 height=337></canvas>",
  );
  const put = async (name) =>
    src.evaluate(
      async (data) => {
        let im = new Image();
        im.src = data;
        await im.decode();
        document.querySelector("canvas").getContext("2d").drawImage(im, 0, 0);
      },
      "data:image/png;base64," +
        fs
          .readFileSync(join(process.argv[2], name + ".png"))
          .toString("base64"),
    );
  await put("play");
  const app = await ctx.newPage();
  await app.setViewportSize({ width: 1200, height: 780 });
  const req = [];
  app.on("request", (r) => req.push(r.url()));
  await app.goto(process.env.PUBLIC_URL || "http://127.0.0.1:5173/");
  await app.getByRole("button", { name: "화면 공유" }).click();
  await app.waitForTimeout(2200);
  console.log(await app.locator(".coach").innerText());
  await app.getByText("약 100%").waitFor({ timeout: 4000 });
  assert.equal(await app.locator(".target").count(), 6);
  const before = await app.locator(".current").innerText();
  await put("play2");
  await app.waitForTimeout(1800);
  console.log(await app.locator(".coach").innerText());
  if (process.env.PUBLIC_URL)
    assert.ok(req.every((u) => u.startsWith(process.env.PUBLIC_URL)));
  await app.getByText("약 100%").waitFor({ timeout: 4000 });
  assert.notEqual(before, await app.locator(".current").innerText());
  assert.equal(await app.locator(".target").count(), 6);
  await app.getByRole("button", { name: "공유 종료" }).click();
} finally {
  await b.close();
}
