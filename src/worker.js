// AI 모델을 화면과 분리된 스레드에서 실행한다. 앱에는 모델이 들어 있고, 웹은 처음 한 번 내려받는다.
import {
  AutoModelForSeq2SeqLM, AutoTokenizer, SiglipTextModel, SiglipVisionModel, Tensor, env,
} from "@huggingface/transformers";
import ortWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import ortMjs from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import { MODELS } from "./models.js";
import { findWords, isKorean, lookup } from "./words.js";

const SIZE = 224;
const THUMB = 400;

env.allowRemoteModels = __WEB__;
env.allowLocalModels = !__WEB__;
env.useBrowserCache = __WEB__;
if (__WEB__) {
  // 라이브러리가 토크나이저 설정만은 고정한 버전과 저장된 파일을 무시하고 매번 인터넷에서
  // 확인해서, 오프라인에서 멈춘다. 고정한 버전으로 바꾸고 저장된 파일을 먼저 쓴다.
  env.fetch = async (input, init) => {
    let url = String(input?.url ?? input);
    for (const { repo, revision } of Object.values(MODELS)) {
      url = url.replace(`${repo}/resolve/main/`, `${repo}/resolve/${revision}/`);
    }
    if (url.endsWith("/tokenizer_config.json")) {
      const hit = await caches.match(url).catch(() => null);
      if (hit) return hit;
    }
    return fetch(url, init);
  };
} else {
  env.localModelPath = new URL("/models/", self.location.href).href;
}
env.useWasmCache = false;
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL(ortMjs, self.location.href).href,
  wasm: new URL(ortWasm, self.location.href).href,
};
if (self.crossOriginIsolated) {
  // 컴퓨터가 느려지지 않게 코어를 조금 남긴다
  env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(8, Math.ceil(navigator.hardwareConcurrency * 0.6)));
}

const progress_callback = ({ status, file, name, loaded }) => {
  if (status === "progress") self.postMessage({ type: "download", file: `${name}/${file}`, loaded });
};

function load(kind, name, options) {
  const { repo, revision } = MODELS[name];
  return kind.from_pretrained(__WEB__ ? repo : name, __WEB__ ? { ...options, revision, progress_callback } : options);
}

const CPU = { dtype: "q8", device: "wasm" };

/** 처음 쓸 때 한 번만 불러온다. 실패하면 다음에 다시 시도한다. */
function once(start) {
  let ready = null;
  return () => (ready ??= start().catch((e) => { ready = null; throw e; }));
}

const loadText = once(() => Promise.all([
  load(AutoTokenizer, "search"),
  load(SiglipTextModel, "search", CPU),
]));
const loadTranslator = once(() => Promise.all([
  load(AutoTokenizer, "ko-en"),
  load(AutoModelForSeq2SeqLM, "ko-en", CPU),
]));
// GPU(WebGPU)는 쓰지 않는다. 맥에서 GPU용 모델의 검색 순위가 CPU와 달라 틀린 사진이 먼저 나왔다.
const loadVision = once(() => load(SiglipVisionModel, "search", CPU));

function normalize(data) {
  const v = Float32Array.from(data);
  let sum = 0;
  for (const x of v) sum += x * x;
  const n = Math.sqrt(sum);
  if (!Number.isFinite(n) || n === 0) throw new Error("모델이 잘못된 값을 냈습니다");
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}

async function runVision(model, pixels) {
  const { pooler_output } = await model({
    pixel_values: new Tensor("float32", pixels, [1, 3, SIZE, SIZE]),
  });
  return normalize(pooler_output.data);
}

function draw(bitmap, w, h) {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; // 투명한 PNG는 흰 바탕으로
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas, ctx };
}

async function embedImage(blob) {
  const model = await loadVision();
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw Object.assign(new Error("열 수 없는 사진"), { code: "decode" });
  }
  const { width, height } = bitmap;
  const scale = Math.min(1, THUMB / Math.min(width, height), 1200 / Math.max(width, height));
  const thumb = draw(bitmap, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  const { data } = draw(bitmap, SIZE, SIZE).ctx.getImageData(0, 0, SIZE, SIZE);
  bitmap.close();

  const n = SIZE * SIZE;
  const pixels = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) pixels[c * n + i] = data[i * 4 + c] / 127.5 - 1;
  }
  const [vec, thumbBlob] = await Promise.all([
    runVision(model, pixels),
    thumb.canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }).then((b) => b.arrayBuffer()),
  ]);
  return { vec, thumb: thumbBlob, w: width, h: height };
}

async function embedSentence(text) {
  const [tokenizer, model] = await loadText();
  const { input_ids } = tokenizer([text.toLowerCase()], {
    padding: "max_length", max_length: 64, truncation: true,
  });
  const { pooler_output } = await model({ input_ids });
  return normalize(pooler_output.data);
}

async function toEnglish(text) {
  const known = lookup(text);
  if (known) return known;
  const words = findWords(text);
  try {
    const [tokenizer, model] = await loadTranslator();
    const output = await model.generate({ ...tokenizer([text]), max_new_tokens: 40, num_beams: 1 });
    const [english] = tokenizer.batch_decode(output, { skip_special_tokens: true });
    words.unshift(english.replace(/[.#]/g, "").trim());
  } catch (e) {
    console.error("번역하지 못해 한국어만으로 찾습니다", e);
  }
  return words.filter(Boolean).join(", ");
}

/**
 * 모델이 영어를 훨씬 잘 이해해서, 한국어 검색어는 영어로도 옮겨 두 결과를 반씩 섞는다.
 * 번역이 틀려도 한국어 쪽이 받쳐 준다. (검색어 110개 시험: 한국어만 73개, 섞으면 104개 정답)
 */
async function embedText(input) {
  const text = input.normalize("NFC").trim();
  const original = await embedSentence(text);
  if (!isKorean(text)) return original;
  const english = await toEnglish(text);
  if (!english) return original;
  const translated = await embedSentence(english);
  return normalize(original.map((x, i) => x + translated[i]));
}

const actions = {
  loadText: async () => {
    // 번역 모델은 실패해도 한국어만으로 찾을 수 있고, 다음 검색 때 다시 시도한다
    await Promise.all([loadText(), loadTranslator().catch(() => {})]);
  },
  loadVision: async () => { await loadVision(); },
  embedImage,
  embedText,
};

self.onmessage = async ({ data: { id, action, arg } }) => {
  try {
    self.postMessage({ type: "done", id, result: await actions[action](arg) });
  } catch (e) {
    self.postMessage({ type: "fail", id, message: String(e?.message ?? e), code: e?.code });
  }
};
