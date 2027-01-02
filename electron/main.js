// 프로그램 창을 열고, 사용자가 고른 폴더의 사진만 읽어 화면에 넘긴다.
import { constants, readFileSync, writeFileSync } from "node:fs";
import { copyFile, readFile, readdir, stat } from "node:fs/promises";
import { basename, dirname, extname, join, normalize, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { BrowserWindow, Menu, app, dialog, ipcMain, protocol, session, shell } from "electron";

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, "..", "dist");
const MODELS = app.isPackaged ? join(process.resourcesPath, "models") : join(HERE, "..", "models");
const PHOTO = /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i;
const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".wasm": "application/wasm", ".woff2": "font/woff2",
};

// 사진이 밖으로 나갈 길을 없앤다. 프로그램 엔진이 스스로 하는 접속(맞춤법 사전, 업데이트 확인 등)까지
// 막기 위해 모든 인터넷 주소를 찾을 수 없게 한다.
app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND");
app.commandLine.appendSwitch("no-proxy-server");
app.commandLine.appendSwitch("disable-background-networking");
app.commandLine.appendSwitch("disable-component-update");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

// ---------- 화면 파일과 AI 파일 ----------
async function serve(request) {
  const path = decodeURIComponent(new URL(request.url).pathname);
  const [root, rest] = path.startsWith("/models/") ? [MODELS, path.slice(8)] : [DIST, path];
  const file = normalize(join(root, rest === "/" ? "index.html" : rest));
  if (!file.startsWith(root + sep)) return new Response(null, { status: 403 });
  try {
    const { size } = await stat(file);
    return new Response(request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file)), {
      headers: {
        "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
        "Content-Length": String(size),
        // 아래 두 줄이 있어야 AI가 CPU 코어를 여러 개 쓸 수 있다
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

// ---------- 폴더 ----------
// 사용자가 직접 고른 폴더만 읽는다. 다음에 켤 때도 쓰도록 목록을 저장한다.
const listFile = () => join(app.getPath("userData"), "folders.json");
let allowed = new Set();

function saveAllowed() {
  writeFileSync(listFile(), JSON.stringify([...allowed]));
}

function inside(dir, path) {
  if (!allowed.has(dir)) throw new Error("허용하지 않은 폴더");
  const full = resolve(dir, path);
  if (!full.startsWith(dir.endsWith(sep) ? dir : dir + sep)) throw new Error("폴더 밖의 파일");
  return full;
}

async function list(dir) {
  if (!allowed.has(dir)) throw new Error("허용하지 않은 폴더");
  const found = [];
  const walk = async (folder, prefix) => {
    const entries = await readdir(folder, { withFileTypes: true });
    for (const e of entries) {
      // 숨김 파일과 macOS가 외장 디스크에 만드는 "._" 파일은 사진이 아니다
      if (e.name.startsWith(".")) continue;
      const full = join(folder, e.name);
      if (e.isDirectory()) {
        await walk(full, `${prefix}${e.name}/`).catch(() => {}); // 읽을 권한이 없는 하위 폴더
      } else if (e.isFile() && PHOTO.test(e.name)) {
        const s = await stat(full).catch(() => null);
        if (s) found.push({ path: prefix + e.name, size: s.size, mtime: Math.trunc(s.mtimeMs) });
      }
    }
  };
  try {
    await walk(dir, "");
  } catch {
    return null; // 폴더가 없거나 외장 디스크가 빠져 있음
  }
  return found;
}

async function copyTo(target, source) {
  const ext = extname(source);
  const name = basename(source, ext);
  for (let n = 1; ; n++) {
    try {
      await copyFile(source, join(target, n === 1 ? name + ext : `${name} (${n})${ext}`), constants.COPYFILE_EXCL);
      return;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
  }
}

function handlers(win) {
  // 창에 쓸 문구(title, buttonLabel)는 고른 언어를 아는 화면에서 보낸다
  ipcMain.handle("pick", async (_, { title, buttonLabel }) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title, buttonLabel, properties: ["openDirectory"],
    });
    if (canceled || !filePaths[0]) return null;
    const dir = resolve(filePaths[0]);
    allowed.add(dir);
    saveAllowed();
    return { dir, name: basename(dir) || dir };
  });
  ipcMain.handle("list", (_, dir) => list(dir));
  ipcMain.handle("read", async (_, dir, path) => readFile(inside(dir, path)));
  ipcMain.handle("reveal", (_, dir, path) => shell.showItemInFolder(inside(dir, path)));
  ipcMain.handle("forget", (_, dir) => { allowed.delete(dir); saveAllowed(); });
  ipcMain.handle("copy", async (_, items, { title, buttonLabel }) => {
    const sources = items.map(({ dir, path }) => inside(dir, path));
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title, buttonLabel, properties: ["openDirectory", "createDirectory"],
    });
    if (canceled || !filePaths[0]) return null;
    let copied = 0;
    for (const source of sources) {
      try {
        await copyTo(filePaths[0], source);
        copied++;
      } catch (e) {
        if (e.code !== "ENOENT") throw e; // 원본이 지워진 사진만 건너뛴다
      }
    }
    return { copied, name: basename(filePaths[0]) || filePaths[0] };
  });
}

// ---------- 시작 ----------
if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  try {
    allowed = new Set(JSON.parse(readFileSync(listFile(), "utf8")));
  } catch { /* 처음 실행 */ }

  // 화면에서 하는 접속도 프로그램 안의 파일 말고는 모두 막는다
  session.defaultSession.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !/^(app|blob|data|devtools):/.test(details.url) });
  });
  session.defaultSession.setPermissionRequestHandler((_, __, done) => done(false));
  protocol.handle("app", serve);

  Menu.setApplicationMenu(process.platform === "darwin"
    ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }])
    : null);

  const win = new BrowserWindow({
    width: 1240, height: 840, minWidth: 560, minHeight: 480,
    backgroundColor: "#dfe3e3",
    webPreferences: { preload: join(HERE, "preload.cjs"), backgroundThrottling: false, spellcheck: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  handlers(win);
  win.loadURL("app://local/");
  app.on("second-instance", () => { if (win.isMinimized()) win.restore(); win.focus(); });
});

app.on("window-all-closed", () => app.quit());
