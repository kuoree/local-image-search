// 맥·윈도우 앱: 실제 파일 접근은 electron/main.js가 맡는다.
import { t } from "./i18n.js";

const { desktop } = window;

export const revealText = desktop.platform === "darwin" ? "revealMac" : "revealOther"; // i18n.js의 이름
export const start = async () => true;
export const allowed = async () => true;

export async function pick(folders) {
  const choice = await desktop.pick({ title: t.pickTitle, buttonLabel: t.pickButton });
  if (!choice) return null;
  return folders.find((f) => f.dir === choice.dir) ?? choice;
}
export const list = (folder) => desktop.list(folder.dir);
export const read = async (folder, path) => new Blob([await desktop.read(folder.dir, path)]);
export const reveal = (folder, path) => desktop.reveal(folder.dir, path);
export const copy = (items) => desktop.copy(
  items.map(({ folder, path }) => ({ dir: folder.dir, path })),
  { title: t.copyTitle, buttonLabel: t.copyButton },
);
export const forget = (folder) => desktop.forget(folder.dir);
