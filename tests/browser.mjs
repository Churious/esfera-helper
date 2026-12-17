import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 835 },
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5173/");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.waitForSelector(".start");
  assert.equal(await page.locator(".target,.bottom").count(), 0);
  await page.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      throw new DOMException("test", "NotAllowedError");
    };
  });
  await click("화면 공유");
  await page.waitForSelector("[role=alert]");
  await page.evaluate(async () => {
    const blob = await new Promise((r) =>
      import("/tests/sample.ts").then(({ sample }) => sample().toBlob(r)),
    );
    const data = new DataTransfer();
    data.items.add(new File([blob], "test.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data }));
  });
  await page.getByText("이미지", { exact: true }).waitFor();
  await click("디버그");
  await click("수동 보정");
  await page.locator(".options").getByText("미니맵", { exact: true }).click();
  await page.locator("canvas").scrollIntoViewIfNeeded();
  const b = await page.locator("canvas").boundingBox();
  await page.mouse.move(b.x + 1, b.y + 1);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 1, b.y + b.height - 1);
  await page.mouse.up();
  await page.getByText("직접 지정").waitFor();
  await page.reload();
  await page.waitForSelector(".start");
  assert.ok(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("esfera-v1")).map.w > 0.9,
    ),
  );
  await click("디버그");
  await click("색상 마스크");
  await click("디버그");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  await page.setViewportSize({ width: 1366, height: 835 });
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1920;
    c.height = 1080;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#114473";
    ctx.fillRect(0, 0, 1920, 1080);
    navigator.mediaDevices.getDisplayMedia = async () => {
      const s = c.captureStream(30);
      window.track = s.getVideoTracks()[0];
      window.timer = setInterval(() => {
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, 2, 2);
      }, 33);
      return s;
    };
  });
  await click("화면 공유");
  await page.getByText("공유 중").waitFor();
  await click("디버그");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
  async function read() {
    return (await cdp.send("Performance.getMetrics")).metrics.find(
      (m) => m.name === "TaskDuration",
    ).value;
  }
  await page.waitForTimeout(1200);
  const cpu = await read(),
    start = Date.now(),
    times = [];
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    times.push(
      parseFloat(
        (await page.locator(".bottom").innerText()).match(/([\d.]+) ms/)[1],
      ),
    );
  }
  console.log(
    "renderer main thread %",
    (100000 * ((await read()) - cpu)) / (Date.now() - start),
    "mean ms",
    times.reduce((a, b) => a + b) / times.length,
    await page.locator(".bottom").innerText(),
  );
  await click("공유 종료");
  assert.equal(
    await page.evaluate(() => {
      clearInterval(window.timer);
      return window.track.readyState;
    }),
    "ended",
  );
  await click("다시 연결");
  await page.getByText("공유 중").waitFor();
  await page.evaluate(() => {
    clearInterval(window.timer);
    window.track.dispatchEvent(new Event("ended"));
  });
  await page.getByText("공유 대기").waitFor();
  assert.equal(await page.evaluate(() => window.track.readyState), "ended");
  assert.deepEqual(errors, []);
  console.log("browser checks passed");
} finally {
  await browser.close();
}
