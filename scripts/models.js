// 프로그램에 넣을 AI 파일을 내려받는다. 만들 때 한 번만 필요하고, 사용자는 받을 필요가 없다.
import { createWriteStream, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MODELS } from "../src/models.js";

for (const [name, { repo, revision, files }] of Object.entries(MODELS)) {
  for (const file of files) {
    const target = join("models", name, file);
    if (existsSync(target)) continue;
    mkdirSync(dirname(target), { recursive: true });
    console.log(`받는 중: ${name}/${file}`);
    const res = await fetch(`https://huggingface.co/${repo}/resolve/${revision}/${file}`);
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${target}.part`));
    renameSync(`${target}.part`, target); // 받다가 끊긴 파일을 완성본으로 착각하지 않게 한다
  }
}
