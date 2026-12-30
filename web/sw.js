// 웹 버전에서 두 가지 일을 한다.
// 1) 앱 파일을 저장해 인터넷이 없어도 열리게 한다.
// 2) AI가 CPU 코어를 여러 개 쓸 수 있도록 필요한 응답 헤더를 붙인다.
// 다른 사이트로 가는 요청(AI 다운로드)은 건드리지 않는다.
const CACHE = "locallens-web-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

function withHeaders(res) {
  const headers = new Headers(res.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// 같은 파일도 여는 방식에 따라 요청 헤더가 달라서, 헤더는 무시하고 주소로만 찾는다 (ignoreVary)
async function handle(req) {
  const cache = await caches.open(CACHE);
  if (new URL(req.url).pathname.includes("/assets/")) {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return withHeaders(hit);
  }
  try {
    const res = await fetch(req);
    if (res.status === 200) await cache.put(req, res.clone());
    return res.type === "opaqueredirect" ? res : withHeaders(res);
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return withHeaders(hit);
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "GET" && url.origin === location.origin) e.respondWith(handle(e.request));
});
