// 분석 결과를 프로그램이나 브라우저의 저장 공간(IndexedDB)에 저장한다.
const DB_NAME = "locallens-siglip2-b16-224-q8";

const wrap = (req) => new Promise((ok, no) => {
  req.onsuccess = () => ok(req.result);
  req.onerror = () => no(req.error);
});

let dbPromise;
function open() {
  dbPromise ??= new Promise((ok, no) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("folders", { keyPath: "id" });
      req.result.createObjectStore("photos", { keyPath: "key" });
      req.result.createObjectStore("thumbs");
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
  return dbPromise;
}

async function write(stores, fn) {
  const tx = (await open()).transaction(stores, "readwrite");
  const done = new Promise((ok, no) => {
    tx.oncomplete = ok;
    tx.onabort = () => no(tx.error ?? new Error("분석 결과를 저장하지 못했습니다"));
  });
  fn(...stores.map((s) => tx.objectStore(s)));
  return done;
}

const read = async (store) => (await open()).transaction(store).objectStore(store);

export const allFolders = async () => wrap((await read("folders")).getAll());
export const allPhotos = async () => wrap((await read("photos")).getAll());
export async function getThumb(key) {
  const bytes = await wrap((await read("thumbs")).get(key));
  return bytes && new Blob([bytes], { type: "image/jpeg" });
}
export const putFolder = (f) => write(["folders"], (s) => s.put(f));
export const putPhoto = (photo, thumb) => write(["photos", "thumbs"], (p, t) => {
  p.put(photo);
  t.put(thumb, photo.key);
});
export const deletePhotos = (keys) => write(["photos", "thumbs"], (p, t) => {
  for (const k of keys) { p.delete(k); t.delete(k); }
});
export const deleteFolder = (id) => write(["folders"], (s) => s.delete(id));
