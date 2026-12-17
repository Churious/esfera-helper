import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: process.env.BROWSER });
const page = await browser.newPage({ viewport: { width: 1366, height: 835 } });
page.on("pageerror", (e) => console.log(e));
await page.goto("http://127.0.0.1:5173");
await page.waitForSelector("canvas", { timeout: 5000 });
const path = process.argv[2] + "/";

for (const img of ["esref2", "esref1", "play", "play2"]) {
  await page.locator("input[type=file]").setInputFiles(path + img + ".png");
  await page.waitForTimeout(500);
  console.log(
    img,
    await page.locator(".count").innerText(),
    await page.locator(".bottom").innerText(),
  );
}
await page.locator("input[type=file]").setInputFiles(path + "modes.png");
await page.waitForTimeout(500);
await page.getByText("전체 화면", { exact: true }).click();
await page.waitForTimeout(200);
console.log(
  await page.evaluate(async () => {
    const { aim, gauge } = await import("/src/cv.ts");
    const c = document.querySelector("canvas"),
      ctx = c.getContext("2d"),
      f = ctx.getImageData(0, 0, c.width, c.height);
    const s = c.width / 1000;
    const box = (x, y, w, h) => ({
      x: Math.round(x * s),
      y: Math.round(y * s),
      w: Math.round(w * s),
      h: Math.round(h * s),
    });
    return [
      c.width,
      c.height,
      aim(f, box(326, 98, 144, 144)),
      aim(f, box(834, 98, 144, 144)),
      gauge(f, box(204, 350, 150, 11)),
    ];
  }),
);
await browser.close();
