# LocalLens

기억나는 장면을 적으면 내 컴퓨터에서 그 사진을 찾아주는 프로그램입니다. Mac·Windows 앱과 웹으로 쓸 수 있습니다.

**[앱 다운로드와 설치 방법](https://kuoree.github.io/local-image-search/)** 또는 **[웹에서 써보기](https://kuoree.github.io/local-image-search/web/)** (컴퓨터의 Chrome, Edge)

- "바닷가에서 뛰는 강아지"처럼 평소 말하듯 한국어로 검색합니다.
- 사진이 컴퓨터 밖으로 나가지 않습니다. 앱은 AI가 안에 들어 있어 모든 인터넷 접속을 막아 두고, 웹은 처음에 AI를 내려받을 때만 인터넷을 씁니다.
- 아이폰 HEIC를 포함해 JPG, PNG, WebP, GIF, BMP, AVIF 사진을 찾습니다.
- 켤 때마다 새로 추가되거나 바뀐 사진만 분석합니다. 원본은 읽기만 합니다.
- 비슷한 사진 찾기, 여러 장 골라 복사하기, 폴더에서 바로 보기를 할 수 있습니다.

## 한국어 검색 방식

AI 모델이 영어를 더 잘 이해해서, 한국어 검색어를 컴퓨터 안에서 영어로 옮긴 뒤 두 결과를 반씩 섞습니다.
검색어 110개가 같은 뜻의 영어와 짝지어지는지 시험했을 때 정답이 73개에서 104개로 늘었습니다.
엉뚱하게 찾는 단어는 `src/words.js`에 추가하면 됩니다.

## 개발

Node.js 22 이상이 필요합니다.

```bash
npm install
npm start          # AI 파일을 받고(처음 한 번, 약 500MB) 프로그램을 켠다
npm run pack       # release/ 에 설치 파일을 만든다
npm run build:web  # 웹 버전을 만든다. npm run preview:web 으로 열어 본다
npm test           # 만든 앱과 웹을 켜서 전체 흐름을 확인한다
```

| 파일 | 역할 |
|---|---|
| `electron/main.js` | 창, 폴더 읽기, 인터넷 차단 |
| `src/main.js` | 화면과 전체 흐름 |
| `src/worker.js` | AI 실행과 한국어 처리 |
| `src/words.js` | 한국어 단어 사전 |
| `src/platform-app.js`, `src/platform-web.js` | 앱과 웹이 폴더를 다루는 방식 |
| `src/store.js` | 분석 결과 보관 |
| `site/` | 다운로드 페이지 |

## 사용한 것

[THIRD_PARTY.md](THIRD_PARTY.md)에 AI 모델과 라이브러리의 출처와 라이선스를 적어 두었습니다.
