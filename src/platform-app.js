// 맥·윈도우 앱: 실제 파일 접근은 electron/main.js가 맡는다.
const { desktop } = window;

export const revealLabel = desktop.platform === "darwin" ? "Finder에서 보기" : "폴더에서 보기";
export const start = async () => true;
export const allowed = async () => true;

export async function pick(folders) {
  const choice = await desktop.pick();
  if (!choice) return null;
  return folders.find((f) => f.dir === choice.dir) ?? choice;
}
export const list = (folder) => desktop.list(folder.dir);
export const read = async (folder, path) => new Blob([await desktop.read(folder.dir, path)]);
export const reveal = (folder, path) => desktop.reveal(folder.dir, path);
export const copy = (items) => desktop.copy(items.map(({ folder, path }) => ({ dir: folder.dir, path })));
export const forget = (folder) => desktop.forget(folder.dir);
