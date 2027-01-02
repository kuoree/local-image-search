import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";
import * as store from "./store.js";
import { heicToJpeg, isHeic, platform, readPhoto } from "./files.js";
import { TOTAL_MB } from "./models.js";
import { paintText, setLang, t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const PAGE = 120;
const num = (n) => n.toLocaleString("en-US");
/** 개수를 [숫자, 쉼표를 넣은 글자]로 넘긴다. 영어는 숫자에 따라 photo와 photos가 갈린다. */
const qty = (n) => [n, num(n)];
/** 화면에 그대로 보여줄 오류. 언어를 바꾸면 따라 바뀌도록 문구가 아니라 함수를 담는다. */
const fail = (text) => Object.assign(new Error(text()), { text });

// ---------- 상태 ----------
const photos = new Map(); // key -> { key, folderId, path, size, mtime, w, h, vec }
const folders = new Map(); // id -> { id, name, dir(앱) 또는 handle(웹) }
const skipped = new Map(); // key -> 표시할 경로
const picked = new Set();
let shown = []; // 현재 화면의 사진 순서
let visible = PAGE;
let similarTo = null;
let stopRequested = false;
let busy = false;

// ---------- AI 스레드 ----------
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
const waiting = new Map();
let nextId = 0;
const downloads = new Map(); // 웹에서만 쓴다

worker.onmessage = ({ data }) => {
  if (data.type === "download") {
    downloads.set(data.file, data.loaded);
    showDownload();
    return;
  }
  const { ok, no } = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.type === "done") ok(data.result);
  else no(Object.assign(new Error(data.message), { code: data.code }));
};
worker.onerror = (e) => {
  for (const { no } of waiting.values()) no(new Error(e.message || "worker failed"));
  waiting.clear();
};
const ai = (action, arg) => new Promise((ok, no) => {
  const id = nextId++;
  waiting.set(id, { ok, no });
  worker.postMessage({ id, action, arg });
});

// ---------- 진행 표시 ----------
let jobText = null; // 지금 언어의 문구를 돌려주는 함수
function setJob(text, value, stoppable = false) {
  jobText = text;
  $("job").hidden = text === null;
  $("job-text").textContent = text?.() ?? "";
  if (text === null) return;
  if (value === undefined) $("job-bar").removeAttribute("value");
  else $("job-bar").value = value;
  $("job-stop").hidden = !stoppable;
}

let preparing = false;
function showDownload() {
  if (!preparing) return;
  const mb = [...downloads.values()].reduce((a, b) => a + b, 0) / 1e6;
  setJob(() => t.downloading(num(Math.round(Math.min(mb, TOTAL_MB))), TOTAL_MB), Math.min(1, mb / TOTAL_MB));
}

async function prepare(action) {
  preparing = true;
  setJob(() => t.starting);
  try {
    await ai(action);
  } catch (e) {
    console.error(e);
    throw fail(() => (__WEB__ ? t.downloadFailed : t.startFailed));
  } finally {
    preparing = false;
    setJob(null);
  }
}

let noticeText = null;
function notice(text) {
  noticeText = text;
  $("notice").textContent = text?.() ?? "";
  $("notice").hidden = !text;
}

// ---------- 사진 분석 ----------
let jobs = Promise.resolve();
function enqueue(fn) {
  jobs = jobs.then(async () => {
    busy = true;
    stopRequested = false;
    refreshControls();
    try {
      await fn();
    } catch (e) {
      console.error(e);
      notice(e?.text ?? (() => (e?.name === "QuotaExceededError" ? t.diskFull : t.analyzeFailed)));
    } finally {
      busy = false;
      setJob(null);
      refreshControls();
      refresh();
    }
  });
  return jobs;
}

async function sync(folder) {
  setJob(() => t.scanning(folder.name));
  const found = await platform.list(folder);
  if (!found) throw fail(() => t.folderMissing(folder.name));
  const seen = new Set();
  const todo = [];
  for (const item of found) {
    const key = `${folder.id}/${item.path}`;
    seen.add(key);
    const old = photos.get(key);
    if (!old || old.size !== item.size || old.mtime !== item.mtime) todo.push({ key, ...item });
  }

  for (const key of skipped.keys()) if (key.startsWith(`${folder.id}/`)) skipped.delete(key);
  const gone = [...photos.values()].filter((p) => p.folderId === folder.id && !seen.has(p.key));
  await forget(gone.map((p) => p.key));

  if (!seen.size) {
    notice(() => t.folderEmpty(folder.name));
    return;
  }
  await prepare("loadText");
  if (!todo.length) return;
  await prepare("loadVision");

  todo.sort((a, b) => b.mtime - a.mtime); // 최근 사진부터
  let done = 0, next = 0, lastPaint = 0, fatal = null;
  const started = performance.now();
  const progress = () => {
    const rate = done / (performance.now() - started);
    const left = (todo.length - done) / rate;
    const now = done;
    setJob(() => t.analyzing(num(now), num(todo.length), now >= 20 && remaining(left)), done / todo.length, true);
  };
  progress();

  const lane = async () => {
    while (next < todo.length && !stopRequested && !fatal) {
      const { key, path, size, mtime } = todo[next++];
      try {
        const blob = await readPhoto(folder, path);
        if (!blob) throw Object.assign(new Error("unreadable"), { code: "decode" });
        const { thumb, ...info } = await analyze(blob, path);
        const photo = { key, folderId: folder.id, path, size, mtime, ...info };
        await store.putPhoto(photo, thumb);
        photos.set(key, photo);
      } catch (e) {
        if (e?.code === "decode") {
          skipped.set(key, `${folder.name}/${path}`);
        } else {
          fatal ??= e ?? new Error("analysis failed");
        }
      }
      done++;
      progress();
      if (performance.now() - lastPaint > 1500) {
        lastPaint = performance.now();
        refresh();
      }
    }
  };
  await Promise.all([lane(), lane(), lane()]);
  if (fatal) throw fatal;
  if (stopRequested) notice(() => t.stopped);
}

async function analyze(blob, path) {
  try {
    return await ai("embedImage", blob);
  } catch (e) {
    if (e.code !== "decode" || !isHeic(path)) throw e;
    let jpeg;
    try {
      jpeg = await heicToJpeg(blob);
    } catch {
      throw e;
    }
    return ai("embedImage", jpeg);
  }
}

function remaining(ms) {
  const min = Math.ceil(ms / 60_000);
  if (min <= 1) return t.underMinute;
  return min < 60 ? t.minutes(min) : t.hours(Math.floor(min / 60), min % 60);
}

async function forget(keys) {
  if (!keys.length) return;
  await store.deletePhotos(keys);
  for (const k of keys) {
    photos.delete(k);
    picked.delete(k);
    dropTile(k);
  }
}

// ---------- 폴더 ----------
async function addFolder() {
  notice(null);
  let folder;
  try {
    folder = await platform.pick([...folders.values()]);
  } catch (e) {
    console.error(e);
    notice(() => t.folderFailed);
    return;
  }
  if (!folder) return;
  if (!folder.id) {
    folder = { id: crypto.randomUUID(), ...folder };
    await store.putFolder(folder);
    folders.set(folder.id, folder);
    showScreen();
  }
  await enqueue(() => sync(folder));
}

async function rescan(ask) {
  notice(null);
  const blocked = [];
  for (const folder of folders.values()) {
    if (await platform.allowed(folder, ask)) enqueue(() => sync(folder));
    else blocked.push(folder.name);
  }
  if (ask && blocked.length) notice(() => t.blocked(blocked));
}

async function removeFolder(folder) {
  await enqueue(async () => {
    await forget([...photos.values()].filter((p) => p.folderId === folder.id).map((p) => p.key));
    await store.deleteFolder(folder.id);
    await platform.forget(folder);
    folders.delete(folder.id);
    for (const key of skipped.keys()) if (key.startsWith(`${folder.id}/`)) skipped.delete(key);
  });
  if (folders.size) paintFolders();
  else {
    $("folders").close();
    $("q").value = "";
    showScreen();
  }
}

function paintFolders() {
  $("folder-list").replaceChildren(...[...folders.values()].map((folder) => {
    const li = document.createElement("li");
    const count = [...photos.values()].filter((p) => p.folderId === folder.id).length;
    const label = document.createElement("span");
    label.textContent = t.folderCount(folder.name, ...qty(count));
    const remove = document.createElement("button");
    remove.textContent = t.removeFolder;
    remove.setAttribute("aria-label", t.removeFolderNamed(folder.name));
    remove.disabled = busy;
    remove.onclick = () => removeFolder(folder);
    li.append(label, remove);
    return li;
  }));
  $("skipped").hidden = !skipped.size;
  $("skipped").querySelector("summary").textContent = t.skipped(...qty(skipped.size));
  $("skipped").querySelector("ul").replaceChildren(...[...skipped.values()].slice(0, 500).map((p) => {
    const li = document.createElement("li");
    li.textContent = p;
    return li;
  }));
}

// ---------- 검색 ----------
const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const byScore = (vec, list) => {
  const score = new Map(list.map((p) => [p, dot(p.vec, vec)]));
  return list.sort((a, b) => score.get(b) - score.get(a));
};

const textVecs = new Map();
let searchRun = 0;

async function refresh() {
  const run = ++searchRun;
  const query = $("q").value.trim();
  let vec = null;
  if (similarTo) vec = photos.get(similarTo)?.vec;
  else if (query) {
    if (!textVecs.has(query)) {
      $("summary").textContent = t.searching(query);
      try {
        textVecs.set(query, await ai("embedText", query));
      } catch (e) {
        console.error(e);
        if (run === searchRun) notice(() => (__WEB__ ? t.searchFailedWeb : t.searchFailedApp));
        return;
      }
    }
    vec = textVecs.get(query);
  }
  if (run !== searchRun) return; // 그사이 검색어가 바뀜

  const list = [...photos.values()];
  shown = vec ? byScore(vec, list) : list.sort((a, b) => b.mtime - a.mtime);
  paint(Boolean(vec));
}

function newSearch() {
  visible = PAGE;
  window.scrollTo(0, 0);
  refresh();
}

let typing;
$("q").addEventListener("input", () => {
  similarTo = null;
  clearTimeout(typing);
  typing = setTimeout(newSearch, 350);
});
$("q").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  clearTimeout(typing);
  similarTo = null;
  newSearch();
});
$("similar-chip").onclick = () => { similarTo = null; newSearch(); $("q").focus(); };

function findSimilar(key) {
  similarTo = key;
  $("q").value = "";
  $("viewer").close();
  newSearch();
}

// ---------- 화면 ----------
const tiles = new Map();

function dropTile(key) {
  const tile = tiles.get(key);
  if (!tile) return;
  URL.revokeObjectURL(tile.querySelector("img").src);
  tiles.delete(key);
}

const fileName = (photo) => photo.path.split("/").at(-1);

function labelTile(tile, photo) {
  tile.querySelector(".photo").setAttribute("aria-label", t.open(fileName(photo)));
  tile.querySelector("input").setAttribute("aria-label", t.select(fileName(photo)));
}

function makeTile(photo) {
  const tile = document.createElement("figure");
  const ratio = Math.min(2.6, Math.max(0.5, photo.w / photo.h));
  tile.style.setProperty("--ratio", ratio);
  const open = document.createElement("button");
  open.className = "photo";
  open.onclick = () => view(photo.key);
  const img = document.createElement("img");
  img.alt = "";
  open.append(img);
  const check = document.createElement("input");
  check.type = "checkbox";
  check.onchange = () => {
    if (check.checked) picked.add(photo.key);
    else picked.delete(photo.key);
    paintPicked();
  };
  tile.append(open, check);
  labelTile(tile, photo);
  tile.insertAdjacentHTML("beforeend",
    '<svg class="mark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M7 5C30 2 72 4 95 3c3 28 1 66 1 92C68 97 30 95 4 97 2 66 5 30 3 2"/></svg>');
  store.getThumb(photo.key).then((blob) => { if (blob) img.src = URL.createObjectURL(blob); });
  tile.mtime = photo.mtime;
  return tile;
}

function tileFor(photo) {
  if (tiles.get(photo.key)?.mtime !== photo.mtime) {
    dropTile(photo.key);
    tiles.set(photo.key, makeTile(photo));
  }
  return tiles.get(photo.key);
}

function paint(ranked) {
  $("grid").replaceChildren(...shown.slice(0, visible).map(tileFor));
  const total = qty(photos.size);
  $("summary").textContent = !photos.size ? ""
    : ranked ? t.ranked(...total) : t.recent(...total);
  const source = similarTo && photos.get(similarTo);
  $("similar-chip").hidden = !source;
  if (source) $("similar-chip").textContent = t.similarTo(fileName(source));
  $("empty").hidden = Boolean(photos.size) || busy;
  paintPicked();
}

function paintPicked() {
  for (const [key, tile] of tiles) {
    const on = picked.has(key);
    tile.classList.toggle("on", on);
    tile.querySelector("input").checked = on;
  }
  $("picked").hidden = !picked.size;
  $("picked-count").textContent = t.pickedCount(...qty(picked.size));
}

function refreshControls() {
  $("rescan").disabled = busy;
  if ($("folders").open) paintFolders();
}

function showScreen() {
  $("welcome").hidden = folders.size > 0;
  $("library").hidden = folders.size === 0;
}

new IntersectionObserver((entries) => {
  if (entries[0].isIntersecting && visible < shown.length) {
    $("grid").append(...shown.slice(visible, visible + PAGE).map(tileFor));
    visible += PAGE;
    paintPicked();
  }
}, { rootMargin: "1200px" }).observe($("more"));

// ---------- 크게 보기 ----------
let viewing = null;
let viewUrl = null;

async function view(key) {
  const photo = photos.get(key);
  viewing = key;
  if (!$("viewer").open) $("viewer").showModal();
  $("view-name").textContent = fileName(photo);
  $("view-path").textContent = `${folders.get(photo.folderId).name}/${photo.path}`;
  $("view-note").textContent = "";
  const at = shown.findIndex((p) => p.key === key);
  $("view-prev").disabled = at <= 0;
  $("view-next").disabled = at < 0 || at >= shown.length - 1;

  setViewImage(await store.getThumb(key)); // 원본을 여는 동안 작은 사진을 먼저 보여준다
  const file = await readPhoto(folders.get(photo.folderId), photo.path);
  if (viewing !== key) return;
  $("view-save").disabled = $("view-reveal").disabled = !file;
  if (!file) {
    $("view-note").textContent = t.noOriginal;
    return;
  }
  try {
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.src = url;
    await probe.decode().finally(() => URL.revokeObjectURL(url));
    if (viewing === key) setViewImage(file);
  } catch {
    if (!isHeic(photo.path)) return;
    const jpeg = await heicToJpeg(file).catch(() => null);
    if (jpeg && viewing === key) setViewImage(jpeg);
  }
}

function setViewImage(blob) {
  if (viewUrl) URL.revokeObjectURL(viewUrl);
  viewUrl = blob ? URL.createObjectURL(blob) : null;
  $("view-img").src = viewUrl ?? "";
}

function step(by) {
  const next = shown[shown.findIndex((p) => p.key === viewing) + by];
  if (next) view(next.key);
}

$("view-prev").onclick = () => step(-1);
$("view-next").onclick = () => step(1);
$("view-similar").onclick = () => findSimilar(viewing);
$("view-close").onclick = () => $("viewer").close();
$("viewer").onclose = () => { viewing = null; };
$("viewer").onclick = (e) => { if (e.target === $("viewer")) $("viewer").close(); };
$("viewer").onkeydown = (e) => {
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
};
$("view-save").onclick = () => save([viewing]);

async function save(keys) {
  notice(null);
  try {
    const items = keys.map((k) => photos.get(k)).map((p) => ({ folder: folders.get(p.folderId), path: p.path }));
    const done = await platform.copy(items);
    if (!done) return;
    const missing = items.length - done.copied;
    notice(() => t.copied(...qty(done.copied), done.name) + (missing ? t.copyMissing(...qty(missing)) : ""));
  } catch (e) {
    console.error(e);
    notice(() => t.copyFailed);
  }
}

$("view-reveal").hidden = !platform.revealText;
if (platform.revealText) $("view-reveal").dataset.t = platform.revealText;
$("view-reveal").onclick = () => {
  const photo = photos.get(viewing);
  platform.reveal(folders.get(photo.folderId), photo.path);
};
$("picked-save").onclick = () => save([...picked]);
$("picked-clear").onclick = () => { picked.clear(); paintPicked(); };

$("pick-first").onclick = addFolder;
$("folder-add").onclick = () => { $("folders").close(); addFolder(); };
$("rescan").onclick = () => rescan(true);
$("job-stop").onclick = () => { stopRequested = true; $("job-stop").hidden = true; };
$("manage").onclick = () => { paintFolders(); $("folders").showModal(); };
$("folders-close").onclick = () => $("folders").close();

// ---------- 언어 ----------
for (const select of document.querySelectorAll("select.lang")) {
  select.onchange = () => {
    setLang(select.value);
    for (const [key, tile] of tiles) if (photos.has(key)) labelTile(tile, photos.get(key));
    if (jobText) $("job-text").textContent = jobText();
    if (noticeText) $("notice").textContent = noticeText();
    refresh();
  };
}

// ---------- 시작 ----------
paintText();
async function begin() {
  if (!(await platform.start())) {
    $("welcome").hidden = false;
    $("pick-first").hidden = true;
    $("unsupported").hidden = false;
    return;
  }
  for (const f of await store.allFolders()) folders.set(f.id, f);
  for (const p of await store.allPhotos()) photos.set(p.key, p);
  showScreen();
  if (folders.size) {
    await refresh();
    rescan(false); // 켤 때마다 새 사진을 확인한다. 웹에서는 이미 허용된 폴더만 확인한다
  }
}
begin();
