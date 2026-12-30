import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// 같은 코드로 두 가지를 만든다: 앱(npm run build)과 웹(npm run build:web)
export default defineConfig(({ mode }) => {
  const web = mode === "web";
  return {
    base: "./",
    publicDir: web ? "web" : false,
    define: { __WEB__: web },
    resolve: { alias: { "#platform": fileURLToPath(new URL(`src/platform-${web ? "web" : "app"}.js`, import.meta.url)) } },
    build: { outDir: web ? "dist-web" : "dist", target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
    worker: { format: "es" },
    plugins: [page(web), localModels],
  };
});

// index.html에서 <!-- app --> 또는 <!-- web --> 로 감싼 부분 중 해당하는 것만 남긴다
const page = (web) => ({
  name: "page",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => {
      const drop = web ? "app" : "web";
      const out = html.replace(new RegExp(`\\s*<!-- ${drop} -->[\\s\\S]*?<!-- /${drop} -->`, "g"), "").replace(/\s*<!-- \/?(app|web) -->/g, "");
      // 앱은 어디에도 접속하지 않고, 웹은 AI를 내려받는 곳에만 접속한다
      return web ? out.replace("connect-src 'self'", "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co") : out;
    },
  },
});

// 시험용: AI 서버에 접속할 수 없는 곳에서 LOCAL_MODELS 폴더의 모델을 대신 준다
const localModels = {
  name: "local-models",
  configurePreviewServer(server) {
    if (!process.env.LOCAL_MODELS) return;
    server.middlewares.use("/__models", (req, res) => {
      const file = join(process.env.LOCAL_MODELS, req.url);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Content-Length", statSync(file).size);
      createReadStream(file).pipe(res);
    });
  },
};
