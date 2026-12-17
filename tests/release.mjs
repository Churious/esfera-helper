import { chromium } from "playwright";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  unlinkSync,
  rmdirSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { patterns } from "../src/guide.ts";

const prefix = "/esfera-helper/";
let url = process.env.PUBLIC_URL,
  server;
const args = [
  "--auto-select-tab-capture-source-by-title=Esfera Release Fixture",
  "--enable-usermedia-screen-capturing",
];
if (!url) {
  const temp = mkdtempSync(join(tmpdir(), "esfera-https-"));
  const keyfile = join(temp, "server.key"),
    certfile = join(temp, "server.pem");
  const winSSL = "C:/Program Files/Git/usr/bin/openssl.exe";
  const openssl =
    process.env.OPENSSL ?? (existsSync(winSSL) ? winSSL : "openssl");
  try {
    execFileSync(
      openssl,
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
        "-keyout",
        keyfile,
        "-out",
        certfile,
      ],
      { stdio: "pipe" },
    );
    const cert = readFileSync(certfile),
      key = readFileSync(keyfile);
    const spki = new X509Certificate(cert).publicKey.export({
      type: "spki",
      format: "der",
    });
    args.push(
      "--ignore-certificate-errors-spki-list=" +
        createHash("sha256").update(spki).digest("base64"),
    );
    server = createServer({ cert, key }, (req, res) => {
      const file =
        req.url === prefix ? "index.html" : req.url.slice(prefix.length);
      if (
        !req.url.startsWith(prefix) ||
        !/^(index\.html|assets\/[a-zA-Z0-9_-]+\.(css|js)|LICENSE|THIRD_PARTY_NOTICES\.md)$/.test(
          file,
        ) ||
        !existsSync(join("dist", file))
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      const mime = file.endsWith(".js")
        ? "text/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : file.endsWith(".html")
            ? "text/html"
            : "text/plain";
      res.writeHead(200, { "Content-Type": mime + "; charset=utf-8" });
      res.end(readFileSync(join("dist", file)));
    });
  } finally {
    for (const f of [keyfile, certfile]) if (existsSync(f)) unlinkSync(f);
    rmdirSync(temp);
  }
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = "https://127.0.0.1:" + server.address().port + prefix;
}
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.BROWSER,
    args,
  });
  console.log("HTTPS", url, browser.version());
  const context = await browser.newContext({
    viewport: { width: 1366, height: 865 },
  });
  const fixture = await context.newPage();
  await fixture.setContent(
    "<title>Esfera Release Fixture</title><canvas width=800 height=600></canvas>",
  );
  await fixture.evaluate((points) => {
    const c = document.querySelector("canvas").getContext("2d");
    c.fillRect(0, 0, 800, 600);
    for (const [x, y] of points) {
      c.fillStyle = "red";
      c.beginPath();
      c.arc(240 + x * 2, 50 + y * 2, 4, 0, 7);
      c.fill();
    }
  }, patterns.B);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) =>
    requests.push([r.method(), r.url(), r.resourceType()]),
  );
  page.on("requestfailed", (r) => errors.push(r.url()));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("websocket", (ws) => errors.push(ws.url()));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(url);
  await page.waitForSelector(".start");
  assert.ok(await page.evaluate(() => window.isSecureContext));
  assert.equal(await page.locator(".target").count(), 0);
  if (process.env.PREVIEW)
    await page.screenshot({ path: "docs/preview.png", fullPage: true });
  await click("라이트 모드");
  await page.reload();
  await page.waitForSelector(".light");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("컴팩트 모드");
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  if (process.env.PREVIEW)
    await page.screenshot({ path: "docs/compact.png", fullPage: true });
  await page.setViewportSize({ width: 1366, height: 865 });
  await click("컴팩트 모드");
  const count = requests.length;
  if (process.env.NATIVE) {
    await click("화면 공유");
    await page.getByText("B형 추정").waitFor();
    await fixture.close();
    await page.getByRole("button", { name: "다시 연결" }).waitFor();
    const other = await context.newPage();
    await other.setContent(
      "<title>Esfera Release Fixture</title><p>fixture</p>",
    );
    await page.bringToFront();
    await click("다시 연결");
    await page.getByText("공유 중", { exact: true }).waitFor();
    await click("공유 종료");
    await page.getByText("공유 대기", { exact: true }).waitFor();
    console.log("native capture, end and reconnect passed");
  }
  if (process.env.GAME_FIXTURE) {
    await page
      .locator("input[type=file]")
      .setInputFiles(process.env.GAME_FIXTURE);
    await page.getByText("B형 추정").waitFor();
    assert.equal(await page.locator(".target").count(), 10);
    console.log("local B screenshot passed");
  }
  await page.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      throw new DOMException("test", "NotReadableError");
    };
  });
  await click("화면 공유");
  await page.getByText(/게임 화면을 읽지 못했습니다/).waitFor();
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
      value: undefined,
    });
  });
  await click("다크 모드");
  await page
    .getByText(/이 브라우저에서는 화면 공유를 지원하지 않습니다/)
    .waitFor();
  await page.locator(".lookup summary").click();
  if (!(await page.locator(".chart").first().isVisible()))
    await page.locator(".lookup summary").click();
  assert.equal(await page.locator(".chart").count(), 2);
  assert.ok(!(await page.locator("body").innerText()).includes("연습"));
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
    "esfera-v1",
  ]);
  assert.equal(requests.length, count);
  for (const [method, path, type] of requests) {
    assert.equal(method, "GET");
    assert.ok(
      path.startsWith(url) &&
        ["document", "stylesheet", "script"].includes(type),
      path,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    requests.length,
    "static requests including refresh, zero requests during analysis",
  );
} finally {
  await browser?.close();
  server?.close();
}
