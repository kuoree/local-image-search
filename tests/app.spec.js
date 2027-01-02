// 완성된 프로그램을 실제로 켜서 확인한다. 만든 설치본이 있으면 그것을, 없으면 개발용 실행을 쓴다.
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
// 동기 버전(cpSync, rmSync)은 윈도우에서 한글 경로를 잘못 다룰 수 있어 쓰지 않는다
import { cp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, expect, test } from "@playwright/test";
import { QUERIES } from "./queries.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = [
  `release/mac${process.arch === "arm64" ? "-arm64" : ""}/LocalLens.app/Contents/MacOS/LocalLens`,
  "release/win-unpacked/LocalLens.exe",
  "release/linux-unpacked/locallens",
].map((p) => join(ROOT, p)).find(existsSync);

let work, photos, app, page;
const errors = [];

async function start() {
  const options = {
    executablePath: BUILT,
    args: [...(BUILT ? [] : [ROOT]), `--user-data-dir=${join(work, "data")}`, ...(process.platform === "linux" ? ["--no-sandbox"] : [])],
    timeout: 45_000,
  };
  // 윈도우 검사용 컴퓨터에서는 검사 도구가 첫 연결에서 멈출 때가 있어 다시 시도한다
  for (let n = 1; ; n++) {
    try {
      app = await electron.launch(options);
      break;
    } catch (e) {
      console.log(`실행 ${n}번째 실패: ${e.message.split("\n")[0]}`);
      if (n === 3) throw e;
    }
  }
  page = await app.firstWindow();
  page.on("pageerror", (e) => console.log("화면 오류:", e.message));
  page.on("console", (m) => { if (m.type() === "error") { errors.push(m.text()); console.log("콘솔:", m.text()); } });
}

/** 폴더 선택 창은 자동으로 누를 수 없어 고른 결과만 대신 넣는다. */
const choose = (dir) => app.evaluate(({ dialog }, path) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
}, dir);

const first = () => page.locator("#grid figure").first().getByRole("checkbox");
const idle = () => expect(page.locator("#rescan")).toBeEnabled({ timeout: 4 * 60_000 });
async function search(query) {
  await page.locator("#q").fill(query);
  await page.locator("#q").press("Enter");
}

test.beforeEach(async () => {
  work = mkdtempSync(join(tmpdir(), "locallens-"));
  photos = join(work, "내 사진");
  await cp(join(ROOT, "tests/photos"), photos, { recursive: true });
  await writeFile(join(photos, "._IMG_0001.jpg"), "macOS가 외장 디스크에 만드는 파일");
  expect(readdirSync(photos), "예제 사진 준비").toContain("IMG_0001.jpg");
  await start();
  await page.locator("#welcome .lang").selectOption("ko"); // 시험용 컴퓨터는 영어라 한국어를 고르고 시작한다
});
test.afterEach(async () => {
  await app?.close().catch(() => {});
  await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
});

test("폴더를 골라 분석하고, 검색하고, 껐다 켜도 유지된다", async () => {
  console.log("시험 대상:", BUILT ?? "개발용 실행");
  await choose(photos);
  await page.locator("#pick-first").click();
  await expect(page.locator("#summary")).toHaveText(/사진 5장/, { timeout: 4 * 60_000 });
  await idle();
  for (const [query, name] of Object.entries(QUERIES)) {
    await search(query);
    await expect.soft(first(), query).toHaveAccessibleName(`${name} 선택`, { timeout: 15_000 });
  }

  expect(errors.filter((e) => e.includes("번역하지 못해")), "번역 모델이 동작해야 한다").toEqual([]);

  // 깨진 파일은 목록으로 알려주고, 사진이 아닌 파일은 무시한다
  await page.locator("#manage").click();
  await expect(page.locator("#skipped summary")).toHaveText("열지 못한 사진 1장");
  await page.locator("#folders-close").click();

  // 아이폰 HEIC 원본도 크게 보이고, 비슷한 사진을 찾는다
  await page.getByRole("button", { name: "IMG_0003.heic 크게 보기" }).click();
  await expect.poll(() => page.locator("#view-img").evaluate((i) => i.naturalWidth)).toBeGreaterThan(400);
  await page.locator("#view-similar").click();
  await expect(first()).toHaveAccessibleName("IMG_0003.heic 선택");

  // 선택한 사진을 복사한다. 같은 이름이 있어도 덮어쓰지 않는다
  const out = join(work, "모음");
  await cp(join(photos, "여행"), out, { recursive: true });
  await choose(out);
  await first().check({ force: true });
  await page.locator("#picked-save").click();
  await expect(page.locator("#notice")).toHaveText("1장을 ‘모음’ 폴더에 복사했습니다.");
  expect(readdirSync(out).sort()).toEqual(["IMG_0002.JPG", "IMG_0003 (2).heic", "IMG_0003.heic"]);

  // 언어를 바꾸면 떠 있는 알림까지 모두 바뀐다
  await page.locator("#library .lang").selectOption("en");
  await expect(page.locator("#notice")).toHaveText("Copied 1 photo to “모음”.");
  await expect(page.locator("#summary")).toHaveText("5 photos, best match first");
  await expect(first()).toHaveAccessibleName("Select IMG_0003.heic");
  await expect(page.locator("#view-reveal")).toHaveText(/^Show in (Finder|folder)$/);
  await page.locator("#manage").click();
  await expect(page.locator("#skipped summary")).toHaveText("1 photo couldn’t be opened");
  const english = await page.locator("body").evaluate((b) => { b.querySelectorAll(".lang").forEach((e) => e.remove()); return b.textContent; });
  expect(english.replaceAll(/내 사진|모음|여행/g, "")).not.toMatch(/[가-힣]/);

  // 껐다 켜면 고른 언어가 유지되고, 새 사진은 추가되고 지운 사진은 빠진다
  await app.close();
  await rm(join(photos, "IMG_0005.png"));
  await cp(join(photos, "IMG_0001.jpg"), join(photos, "새 사진.jpg"));
  await start();
  await expect(page.getByRole("button", { name: "View 새 사진.jpg" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View IMG_0005.png" })).toHaveCount(0);
  await idle();

  await page.locator("#manage").click();
  await page.getByRole("button", { name: "Remove 내 사진 from list" }).click();
  await expect(page.locator("#welcome")).toBeVisible();
});

test("인터넷 접속과 허용하지 않은 폴더를 막는다", async () => {
  const web = await page.evaluate(() => fetch("https://example.com").then(() => "접속됨", () => "막힘"));
  expect(web).toBe("막힘");
  // 화면의 보안 설정과 별개로 프로그램 자체도 막는지 확인한다
  const outer = await app.evaluate(({ session }) =>
    session.defaultSession.fetch("https://example.com").then(() => "접속됨", () => "막힘"));
  expect(outer).toBe("막힘");
  const read = (dir, path) => page.evaluate(([d, p]) => window.desktop.read(d, p).then(() => "읽음", (e) => `막힘: ${e.message}`), [dir, path]);
  expect(await read(photos, "IMG_0001.jpg")).toContain("허용하지 않은 폴더");
  await choose(photos);
  await page.evaluate(() => window.desktop.pick({}));
  expect(await read(photos, "IMG_0001.jpg")).toBe("읽음");
  expect(await read(photos, "../data/folders.json")).toContain("폴더 밖의 파일");
});
