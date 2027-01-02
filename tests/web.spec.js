// 웹 버전을 실제 Chrome에서 확인한다.
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect, test } from "@playwright/test";
import { MODELS } from "../src/models.js";
import { QUERIES } from "./queries.js";

const PHOTOS = join(dirname(fileURLToPath(import.meta.url)), "photos");
const URL_ = "http://localhost:4173/";
const LOCAL = process.env.LOCAL_MODELS;
const HF = /huggingface\.co|hf\.co/;
const list = (dir, prefix = "") => readdirSync(dir).flatMap((n) =>
  statSync(join(dir, n)).isDirectory() ? list(join(dir, n), `${prefix}${n}/`) : [prefix + n]);

let context, page, profile;
const errors = [];

test.beforeEach(async ({}, info) => {
  // 시크릿 창 같은 임시 프로필에는 큰 모델 파일이 저장되지 않아 일반 프로필로 연다
  profile = info.outputPath("profile");
  context = await chromium.launchPersistentContext(profile, { channel: "chrome", viewport: { width: 1240, height: 840 } });
  page = await context.newPage();
  page.on("pageerror", (e) => console.log("화면 오류:", e.message));
  page.on("console", (m) => { if (m.type() === "error") { errors.push(m.text()); console.log("콘솔:", m.text()); } });
  if (LOCAL) {
    await context.route(HF, (route) => {
      const url = route.request().url();
      const [name, { repo }] = Object.entries(MODELS).find(([, m]) => url.includes(m.repo));
      const file = url.split("?")[0].split(`${repo}/resolve/`)[1].split("/").slice(1).join("/");
      const headers = { "access-control-allow-origin": "*" };
      return existsSync(join(LOCAL, name, file))
        ? route.fulfill({ status: 302, headers: { ...headers, location: `${URL_}__models/${name}/${file}` } })
        : route.fulfill({ status: 404, headers });
    });
  }
});
test.afterEach(async () => {
  await context.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

/** 폴더 선택 창은 자동으로 누를 수 없어, 브라우저 내부 저장소의 진짜 폴더로 대신한다. */
async function usePicker() {
  const files = list(PHOTOS).map((path) => [path, readFileSync(join(PHOTOS, path)).toString("base64")]);
  await page.evaluate(async (files) => {
    const top = await navigator.storage.getDirectory();
    const root = await top.getDirectoryHandle("내 사진", { create: true });
    for (const [path, data] of files) {
      const parts = path.split("/");
      let dir = root;
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
      const out = await (await dir.getFileHandle(parts.at(-1), { create: true })).createWritable();
      await out.write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      await out.close();
    }
    window.showDirectoryPicker = async ({ mode }) =>
      (mode === "readwrite" ? top.getDirectoryHandle("모음", { create: true }) : root);
  }, files);
}

const first = () => page.locator("#grid figure").first().getByRole("checkbox");
const idle = () => expect(page.locator("#rescan")).toBeEnabled({ timeout: 10 * 60_000 });
async function search(query) {
  await page.locator("#q").fill(query);
  await page.locator("#q").press("Enter");
}

test("웹에서 폴더를 분석하고, 검색하고, 인터넷이 끊겨도 쓸 수 있다", async () => {
  test.setTimeout(15 * 60_000); // AI를 내려받는 시간
  const outside = [];
  page.on("request", (r) => {
    const url = r.url();
    if (r.method() !== "GET" || !(url.startsWith(URL_) || /^(blob|data):/.test(url) || HF.test(new URL(url).hostname))) outside.push(`${r.method()} ${url}`);
  });
  await page.goto(URL_);
  await expect(page.locator("#pick-first")).toBeVisible();
  await page.waitForFunction(() => window.crossOriginIsolated);
  await page.locator("#welcome .lang").selectOption("en");
  await expect(page.locator(".facts")).toContainText("No uploads");
  await page.locator("#welcome .lang").selectOption("ko");
  await expect(page.locator(".facts")).toContainText("사진을 올리지 않습니다");
  await usePicker();
  await page.locator("#pick-first").click();
  await expect(page.locator("#summary")).toHaveText(/사진 5장/, { timeout: 12 * 60_000 });
  await idle();
  for (const [query, name] of Object.entries(QUERIES)) {
    await search(query);
    await expect.soft(first(), query).toHaveAccessibleName(`${name} 선택`, { timeout: 15_000 });
  }
  if (!LOCAL) expect(errors.filter((e) => e.includes("번역하지 못해"))).toEqual([]);

  await page.getByRole("button", { name: "IMG_0003.heic 크게 보기" }).click();
  await expect.poll(() => page.locator("#view-img").evaluate((i) => i.naturalWidth)).toBeGreaterThan(400);
  await expect(page.locator("#view-reveal")).toBeHidden();
  await page.locator("#view-close").click();

  await first().check({ force: true });
  await page.locator("#picked-save").click();
  await expect(page.locator("#notice")).toHaveText("1장을 ‘모음’ 폴더에 복사했습니다.");

  await context.setOffline(true);
  await page.reload();
  await search(Object.keys(QUERIES)[0]);
  await expect(first()).toHaveAccessibleName("IMG_0001.jpg 선택");
  await context.setOffline(false);
  expect(outside, "사진이 밖으로 나가거나 예상하지 못한 곳에 접속하면 안 된다").toEqual([]);
});

test("지원하지 않는 브라우저에서는 앱을 안내한다", async () => {
  await page.addInitScript(() => { delete window.showDirectoryPicker; });
  await page.goto(URL_);
  await page.locator("#welcome .lang").selectOption("ko");
  await expect(page.locator("#unsupported")).toContainText("맥·윈도우 앱");
  await expect(page.locator("#pick-first")).toBeHidden();
});
