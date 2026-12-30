import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";
import * as store from "./store.js";
import { heicToJpeg, isHeic, platform, readPhoto } from "./files.js";
import { TOTAL_MB } from "./models.js";

const $ = (id) => document.getElementById(id);
const PAGE = 120;
const num = (n) => n.toLocaleString("ko-KR");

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
  for (const { no } of waiting.values()) no(new Error(e.message || "AI를 시작하지 못했습니다"));
  waiting.clear();
};
const ai = (action, arg) => new Promise((ok, no) => {
  const id = nextId++;
  waiting.set(id, { ok, no });
  worker.postMessage({ id, action, arg });
});

// ---------- 진행 표시 ----------
function setJob(text, value, stoppable = false) {
  $("job").hidden = text === null;
  if (text === null) return;
  $("job-text").textContent = text;
  if (value === undefined) $("job-bar").removeAttribute("value");
  else $("job-bar").value = value;
  $("job-stop").hidden = !stoppable;
}

let preparing = false;
function showDownload() {
  if (!preparing) return;
  const mb = [...downloads.values()].reduce((a, b) => a + b, 0) / 1e6;
  setJob(`AI를 준비하고 있습니다. ${num(Math.round(Math.min(mb, TOTAL_MB)))}MB / 약 ${TOTAL_MB}MB (처음 한 번만 내려받습니다)`, Math.min(1, mb / TOTAL_MB));
}

async function prepare(action) {
  preparing = true;
  setJob("AI를 켜는 중입니다");
  try {
    await ai(action);
  } catch (e) {
    console.error(e);
    throw new Error(__WEB__
      ? "AI를 내려받지 못했습니다. 인터넷 연결과 저장 공간을 확인한 뒤 ‘새 사진 확인’을 누르세요."
      : "AI를 켜지 못했습니다. 프로그램을 껐다 켠 뒤에도 같으면 다시 설치하세요.");
  } finally {
    preparing = false;
    setJob(null);
  }
}

function notice(text) {
  $("notice").textContent = text ?? "";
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
      notice(e?.name === "QuotaExceededError"
        ? "저장 공간이 부족해 분석을 멈췄습니다. 디스크 공간을 비운 뒤 ‘새 사진 확인’을 누르세요."
        : e.message);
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
  setJob(`‘${folder.name}’에서 사진을 찾고 있습니다`);
  const found = await platform.list(folder);
  if (!found) throw new Error(`‘${folder.name}’ 폴더를 찾을 수 없습니다. 외장 디스크라면 연결한 뒤 다시 시도하세요.`);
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
    notice(`‘${folder.name}’에 사진이 없습니다. 사진이 들어 있는 폴더인지 확인하세요.`);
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
    const left = done >= 20 ? `, ${remaining((todo.length - done) / rate)} 남음` : "";
    setJob(`사진을 분석하고 있습니다. ${num(done)} / ${num(todo.length)}장${left}`, done / todo.length, true);
  };
  progress();

  const lane = async () => {
    while (next < todo.length && !stopRequested && !fatal) {
      const { key, path, size, mtime } = todo[next++];
      try {
        const blob = await readPhoto(folder, path);
        if (!blob) throw Object.assign(new Error("읽을 수 없는 사진"), { code: "decode" });
        const { thumb, ...info } = await analyze(blob, path);
        const photo = { key, folderId: folder.id, path, size, mtime, ...info };
        await store.putPhoto(photo, thumb);
        photos.set(key, photo);
      } catch (e) {
        if (e?.code === "decode") {
          skipped.set(key, `${folder.name}/${path}`);
        } else {
          fatal ??= e ?? new Error("사진을 분석하지 못했습니다");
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
  if (stopRequested) notice("분석을 멈췄습니다. ‘새 사진 확인’을 누르면 이어서 분석합니다.");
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
  if (min <= 1) return "1분 이내";
  return min < 60 ? `약 ${min}분` : `약 ${Math.floor(min / 60)}시간 ${min % 60}분`;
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
    notice("폴더를 열지 못했습니다. 다른 폴더를 골라 보세요.");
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
  if (ask && blocked.length) notice(`‘${blocked.join("’, ‘")}’ 폴더를 볼 수 있도록 허용해야 새 사진을 확인할 수 있습니다.`);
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
    label.textContent = `${folder.name} (${num(count)}장)`;
    const remove = document.createElement("button");
    remove.textContent = "목록에서 빼기";
    remove.setAttribute("aria-label", `${folder.name} 목록에서 빼기`);
    remove.disabled = busy;
    remove.onclick = () => removeFolder(folder);
    li.append(label, remove);
    return li;
  }));
  $("skipped").hidden = !skipped.size;
  $("skipped").querySelector("summary").textContent = `열지 못한 사진 ${num(skipped.size)}장`;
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
      $("summary").textContent = `‘${query}’ 찾는 중입니다`;
      try {
        textVecs.set(query, await ai("embedText", query));
      } catch (e) {
        console.error(e);
        if (run === searchRun) notice(`AI를 켜지 못해 검색할 수 없습니다. ${__WEB__ ? "인터넷 연결을 확인하고 다시 검색하세요." : "프로그램을 껐다 켜 주세요."}`);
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

function makeTile(photo) {
  const tile = document.createElement("figure");
  const ratio = Math.min(2.6, Math.max(0.5, photo.w / photo.h));
  tile.style.setProperty("--ratio", ratio);
  const open = document.createElement("button");
  open.className = "photo";
  open.setAttribute("aria-label", `${fileName(photo)} 크게 보기`);
  open.onclick = () => view(photo.key);
  const img = document.createElement("img");
  img.alt = "";
  open.append(img);
  const check = document.createElement("input");
  check.type = "checkbox";
  check.setAttribute("aria-label", `${fileName(photo)} 선택`);
  check.onchange = () => {
    if (check.checked) picked.add(photo.key);
    else picked.delete(photo.key);
    paintPicked();
  };
  tile.append(open, check);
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
  const total = num(photos.size);
  $("summary").textContent = !photos.size ? ""
    : ranked ? `사진 ${total}장을 비슷한 순서로 보여줍니다` : `사진 ${total}장, 최근 순서`;
  const source = similarTo && photos.get(similarTo);
  $("similar-chip").hidden = !source;
  if (source) $("similar-chip").textContent = `${fileName(source)}와 비슷한 사진 ✕`;
  $("empty").hidden = Boolean(photos.size) || busy;
  $("empty").textContent = "아직 분석한 사진이 없습니다. ‘새 사진 확인’을 눌러 시작하세요.";
  paintPicked();
}

function paintPicked() {
  for (const [key, tile] of tiles) {
    const on = picked.has(key);
    tile.classList.toggle("on", on);
    tile.querySelector("input").checked = on;
  }
  $("picked").hidden = !picked.size;
  $("picked-count").textContent = `${num(picked.size)}장 선택함`;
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
    $("view-note").textContent = "원본을 열 수 없어 작은 사진을 보여줍니다. 파일을 옮겼거나 외장 디스크가 빠져 있는지 확인하세요.";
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
    notice(`${num(done.copied)}장을 ‘${done.name}’ 폴더에 복사했습니다.${missing ? ` 원본을 찾을 수 없는 ${num(missing)}장은 제외했습니다.` : ""}`);
  } catch (e) {
    console.error(e);
    notice("사진을 복사하지 못했습니다. 저장 공간이 충분하고 쓸 수 있는 폴더인지 확인하세요.");
  }
}

$("view-reveal").hidden = !platform.revealLabel;
$("view-reveal").textContent = platform.revealLabel ?? "";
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

// ---------- 시작 ----------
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
