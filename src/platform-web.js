// 웹(Chrome, Edge): 브라우저의 폴더 접근 기능으로 사진을 읽는다. 사진을 밖으로 보내지 않는다.
const PHOTO = /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i;

export const revealLabel = null; // 브라우저는 Finder나 탐색기를 열 수 없다

/** 쓸 수 있는 브라우저인지 확인하고, 처음이면 오프라인 기능을 켜고 한 번 새로 연다. */
export async function start() {
  if (!("showDirectoryPicker" in window) || /Android|iPhone|iPad/.test(navigator.userAgent)) return false;
  try {
    await navigator.serviceWorker.register("./sw.js");
    if (!window.crossOriginIsolated && !sessionStorage.getItem("isolated")) {
      await navigator.serviceWorker.ready;
      sessionStorage.setItem("isolated", "1");
      location.reload();
      await new Promise(() => {});
    }
  } catch (e) {
    console.warn("오프라인 기능을 켜지 못했습니다", e);
  }
  return true;
}

export async function allowed({ handle }, ask) {
  const mode = { mode: "read" };
  try {
    if ((await handle.queryPermission(mode)) === "granted") return true;
    return ask && (await handle.requestPermission(mode)) === "granted";
  } catch {
    return false;
  }
}

async function choose(options) {
  try {
    return await window.showDirectoryPicker(options);
  } catch (e) {
    if (e.name === "AbortError") return null;
    throw e;
  }
}

export async function pick(folders) {
  const handle = await choose({ id: "locallens-photos", mode: "read" });
  if (!handle) return null;
  for (const f of folders) if (await f.handle.isSameEntry(handle)) return f;
  navigator.storage?.persist?.(); // 브라우저가 분석 결과를 임의로 지우지 않게 요청
  return { name: handle.name, handle };
}

export async function list({ handle }) {
  const found = [];
  const walk = async (dir, prefix) => {
    for await (const [name, entry] of dir.entries()) {
      if (name.startsWith(".")) continue;
      if (entry.kind === "directory") {
        await walk(entry, `${prefix}${name}/`).catch(() => {});
      } else if (PHOTO.test(name)) {
        const file = await entry.getFile().catch(() => null); // 훑는 사이 지워진 파일
        if (file) found.push({ path: prefix + name, size: file.size, mtime: file.lastModified });
      }
    }
  };
  try {
    await walk(handle, "");
  } catch {
    return null;
  }
  return found;
}

export async function read(folder, path) {
  if (!(await allowed(folder, true))) throw new Error("폴더 접근을 허용하지 않음");
  const parts = path.split("/");
  let dir = folder.handle;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  return (await dir.getFileHandle(parts.at(-1))).getFile();
}

async function freeName(dir, name) {
  const dot = name.lastIndexOf(".");
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name.slice(0, dot)} (${n})${name.slice(dot)}`;
    try {
      await dir.getFileHandle(candidate);
    } catch (e) {
      if (e.name === "NotFoundError") return candidate;
      if (e.name !== "TypeMismatchError") throw e; // 같은 이름의 폴더가 있으면 다음 번호
    }
  }
}

export async function copy(items) {
  const target = await choose({ id: "locallens-save", mode: "readwrite" });
  if (!target) return null;
  let copied = 0;
  for (const { folder, path } of items) {
    let file;
    try {
      file = await read(folder, path);
    } catch {
      continue; // 원본이 지워진 사진만 건너뛴다
    }
    const out = await (await target.getFileHandle(await freeName(target, path.split("/").at(-1)), { create: true })).createWritable();
    await out.write(file);
    await out.close();
    copied++;
  }
  return { copied, name: target.name };
}

export const reveal = () => {};
export const forget = async () => {};
