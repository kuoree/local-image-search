import * as platform from "#platform"; // vite.config.js가 앱용이나 웹용으로 연결한다

export { platform };

export async function readPhoto(folder, path) {
  try {
    return await platform.read(folder, path);
  } catch {
    return null; // 지워졌거나 외장 디스크가 빠져 있음
  }
}

export const isHeic = (name) => /\.(heic|heif)$/i.test(name);

/** 화면에서 아이폰 HEIC 사진을 바로 못 열어서 JPEG로 바꾼다. */
export async function heicToJpeg(blob) {
  const { heicTo } = await import("heic-to/csp");
  return heicTo({ blob, type: "image/jpeg", quality: 0.9 });
}
