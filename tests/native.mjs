import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: [
    "--auto-select-tab-capture-source-by-title=Esfera Fixture",
    "--enable-usermedia-screen-capturing",
  ],
});
try {
  const context = await browser.newContext();
  const src = await context.newPage();
  await src.setContent(
    "<title>Esfera Fixture</title><canvas width=800 height=600></canvas>",
  );
  const { patterns } = await import("../src/guide.ts");
  await src.evaluate((points) => {
    const ctx = document.querySelector("canvas").getContext("2d");
    ctx.fillRect(0, 0, 800, 600);
    for (const [x, y] of points) {
      ctx.beginPath();
      ctx.fillStyle = "red";
      ctx.arc(250 + x * 2, 50 + y * 2, 4, 0, 7);
      ctx.fill();
    }
  }, patterns.B);
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:5173");
  await page.getByText("화면 공유", { exact: true }).click();
  await page.waitForTimeout(3200);
  await page.getByText("공유 중").waitFor({ timeout: 4000 });
  if ((await page.locator(".target").count()) !== 10)
    throw Error("Expected ten fixture targets");
  await page.getByText("B형 추정").waitFor({ timeout: 3500 });
  await src.evaluate(() => {
    const ctx = document.querySelector("canvas").getContext("2d");
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, 448, 600);
  });
  await page.waitForFunction(
    () => document.querySelectorAll(".target").length === 1,
    null,
    { timeout: 3500 },
  );
  await page.getByText("6-1", { exact: true }).waitFor({ timeout: 3500 });
  await src.evaluate(() => {
    const ctx = document.querySelector("canvas").getContext("2d");
    ctx.fillRect(0, 0, 800, 600);
  });
  await page.waitForTimeout(1000);
  if (await page.getByText("공략 완료").count()) throw Error("false clear");
  if (await page.locator(".target").count()) throw Error("stale marker");
  await src.close();
  await page.waitForTimeout(600);
  await page.getByText("공유 대기").waitFor({ timeout: 4000 });
  console.log("capture ended");
} finally {
  await browser.close();
}
