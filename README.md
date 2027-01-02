# LocalLens

기억나는 장면을 적으면 내 컴퓨터에서 그 사진을 찾아주는 프로그램입니다. Mac·Windows 앱과 웹으로 쓸 수 있습니다.<br>
Describe what you remember, and LocalLens finds that photo on your computer. Use it as a Mac or Windows app, or in your browser.

**[앱 다운로드 · Download the app](https://kuoree.github.io/local-image-search/)**<br>
**[웹에서 써보기 · Try it in your browser](https://kuoree.github.io/local-image-search/web/)** (컴퓨터의 Chrome, Edge · Chrome or Edge on a computer)

[한국어](#한국어) · [English](#english) · [개발 · Development](#development)

## 한국어

- "바닷가에서 뛰는 강아지"처럼 평소 말하듯 한국어나 영어로 검색합니다.
- 사진이 컴퓨터 밖으로 나가지 않습니다. 앱은 AI가 안에 들어 있어 모든 인터넷 접속을 막아 두고, 웹은 처음에 AI를 내려받을 때만 인터넷을 씁니다.
- 아이폰 HEIC를 포함해 JPG, PNG, WebP, GIF, BMP, AVIF 사진을 찾습니다.
- 켤 때마다 새로 추가되거나 바뀐 사진만 분석합니다. 원본은 읽기만 합니다.
- 화면을 한국어와 영어로 볼 수 있습니다. 처음에는 컴퓨터 언어를 따르고, 프로그램 안에서 바꿀 수 있습니다.
- 비슷한 사진 찾기, 여러 장 골라 복사하기, 폴더에서 바로 보기를 할 수 있습니다.

**한국어 검색 방식:** AI 모델이 영어를 더 잘 이해해서, 한국어 검색어를 컴퓨터 안에서 영어로 옮긴 뒤 두 결과를 반씩 섞습니다. 검색어 110개가 같은 뜻의 영어와 짝지어지는지 시험했을 때 정답이 73개에서 104개로 늘었습니다. 엉뚱하게 찾는 단어는 `src/words.js`에 추가하면 됩니다.

## English

- Search the way you talk, in English or Korean: "a dog running on the beach".
- Photos never leave your computer. The AI is built into the app, which blocks all internet access. The browser version uses the internet only to download the AI the first time.
- Works with JPG, PNG, WebP, GIF, BMP, AVIF and iPhone HEIC photos.
- Each time it opens, it analyzes only new or changed photos. Originals are only read.
- Use it in English or Korean. It follows your computer's language at first, and you can switch inside the app.
- Find similar photos, copy several at once, or show a photo in its folder.

**How Korean search works:** The AI model understands English better, so Korean searches are also translated to English on your computer and the two results are blended equally. In a test matching 110 Korean searches to English phrases with the same meaning, correct matches rose from 73 to 104. If a Korean word finds the wrong photos, add it to `src/words.js`.

<a id="development"></a>
## 개발 · Development

Node.js 22 이상이 필요합니다. You need Node.js 22 or later.

```bash
npm install
npm start              # AI 파일을 받고(처음 한 번, 약 500MB) 앱을 켠다 · download the AI (first time only) and open the app
npm run pack           # release/ 에 설치 파일을 만든다 · build installers into release/
npm run build:web      # 웹 버전을 만든다 · build the browser version
npm run preview:web    # 만든 웹 버전을 열어 본다 · serve the browser version
npm test               # 만든 앱과 웹을 켜서 전체 흐름을 확인한다 · test the built app and browser version
```

| 파일 · File | 역할 · Role |
|---|---|
| `electron/main.js` | 창, 폴더 읽기, 인터넷 차단 · Window, folder access, internet blocking |
| `src/main.js` | 화면과 전체 흐름 · Screens and overall flow |
| `src/i18n.js` | 화면 문구(한국어, 영어) · On-screen text (Korean, English) |
| `src/worker.js` | AI 실행과 한국어 처리 · Runs the AI and handles Korean |
| `src/words.js` | 한국어 단어 사전 · Korean word list |
| `src/platform-app.js`, `src/platform-web.js` | 앱과 웹이 폴더를 다루는 방식 · Folder access in the app and browser |
| `src/store.js` | 분석 결과 보관 · Stores analysis results |
| `site/` | 다운로드 페이지 · Download page |

AI 모델과 라이브러리의 출처와 라이선스 · Sources and licenses: [THIRD_PARTY.md](THIRD_PARTY.md)
