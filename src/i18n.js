// 화면에 나오는 모든 문구. 문구를 고치거나 더할 때는 두 언어를 함께 고친다.
// index.html의 data-t, data-t-label, data-t-placeholder 값이 여기의 이름과 이어진다.
const count = (n, text) => `${text} ${n === 1 ? "photo" : "photos"}`;

const ko = {
  // 첫 화면
  title: "기억나는 장면을 적으면<br />그 사진을 찾아줍니다",
  lead: "“바닷가에서 뛰는 강아지”처럼 평소 말하듯 검색하세요. 사진은 이 컴퓨터 안에서만 분석합니다.",
  pickFirst: "사진 폴더 고르기",
  unsupported: '이 브라우저에서는 폴더를 열 수 없습니다. 컴퓨터의 Chrome이나 Edge에서 열거나 <a href="../">맥·윈도우 앱</a>을 받아 주세요.',
  offlineTitle: "인터넷을 쓰지 않습니다",
  offlineText: "프로그램이 모든 인터넷 접속을 막아 둡니다. 와이파이를 끄고 써도 똑같이 동작합니다.",
  noUploadTitle: "사진을 올리지 않습니다",
  noUploadText: "사진을 보내는 기능이 없습니다. AI를 받은 뒤에는 인터넷을 꺼도 똑같이 동작합니다.",
  firstTimeTitle: "처음 한 번",
  firstTimeText: "AI를 약 530MB 내려받습니다. 와이파이에서 시작하세요.",
  oftenTitle: "자주 쓴다면",
  oftenText: '인터넷을 아예 막아 둔 <a href="../">맥·윈도우 앱</a>이 더 편합니다.',
  originalsTitle: "원본은 그대로 둡니다",
  originalsText: "사진을 읽기만 하고 옮기거나 지우지 않습니다.",
  macPhotosTitle: "Mac 사진 앱",
  macPhotosText: "사진 앱에서 <b>파일 &gt; 내보내기</b>로 폴더에 꺼낸 뒤 그 폴더를 고르세요.",

  // 검색 화면
  searchPlaceholder: "어떤 사진을 찾으세요?",
  searchLabel: "사진 검색",
  rescan: "새 사진 확인",
  manage: "폴더 관리",
  stop: "멈추기",
  photos: "사진",
  clearPicked: "선택 해제",
  copyPicked: "선택한 사진 복사",
  pickedCount: (_, n) => `${n}장 선택함`,
  searching: (query) => `‘${query}’ 찾는 중입니다`,
  ranked: (_, n) => `사진 ${n}장을 비슷한 순서로 보여줍니다`,
  recent: (_, n) => `사진 ${n}장, 최근 순서`,
  similarTo: (name) => `${name}와 비슷한 사진 ✕`,
  empty: "아직 분석한 사진이 없습니다. ‘새 사진 확인’을 눌러 시작하세요.",
  open: (name) => `${name} 크게 보기`,
  select: (name) => `${name} 선택`,

  // 크게 보기
  viewer: "사진 크게 보기",
  previous: "이전",
  next: "다음",
  findSimilar: "비슷한 사진 찾기",
  revealMac: "Finder에서 보기",
  revealOther: "폴더에서 보기",
  copyPhoto: "사진 복사",
  close: "닫기",
  noOriginal: "원본을 열 수 없어 작은 사진을 보여줍니다. 파일을 옮겼거나 외장 디스크가 빠져 있는지 확인하세요.",

  // 폴더
  foldersHint: "목록에서 빼도 컴퓨터의 원본 사진은 지워지지 않습니다.",
  addFolder: "폴더 추가",
  folderCount: (name, _, n) => `${name} (${n}장)`,
  removeFolder: "목록에서 빼기",
  removeFolderNamed: (name) => `${name} 목록에서 빼기`,
  skipped: (_, n) => `열지 못한 사진 ${n}장`,
  pickTitle: "사진 폴더 고르기",
  pickButton: "이 폴더 사용",
  copyTitle: "사진을 복사할 폴더 고르기",
  copyButton: "여기에 복사",

  // 진행
  downloading: (mb, total) => `AI를 준비하고 있습니다. ${mb}MB / 약 ${total}MB (처음 한 번만 내려받습니다)`,
  starting: "AI를 켜는 중입니다",
  scanning: (name) => `‘${name}’에서 사진을 찾고 있습니다`,
  analyzing: (done, total, left) => `사진을 분석하고 있습니다. ${done} / ${total}장${left ? `, ${left} 남음` : ""}`,
  underMinute: "1분 이내",
  minutes: (m) => `약 ${m}분`,
  hours: (h, m) => `약 ${h}시간 ${m}분`,

  // 알림
  downloadFailed: "AI를 내려받지 못했습니다. 인터넷 연결과 저장 공간을 확인한 뒤 ‘새 사진 확인’을 누르세요.",
  startFailed: "AI를 켜지 못했습니다. 프로그램을 껐다 켠 뒤에도 같으면 다시 설치하세요.",
  searchFailedWeb: "AI를 켜지 못해 검색할 수 없습니다. 인터넷 연결을 확인하고 다시 검색하세요.",
  searchFailedApp: "AI를 켜지 못해 검색할 수 없습니다. 프로그램을 껐다 켜 주세요.",
  diskFull: "저장 공간이 부족해 분석을 멈췄습니다. 디스크 공간을 비운 뒤 ‘새 사진 확인’을 누르세요.",
  analyzeFailed: "사진을 분석하지 못했습니다. ‘새 사진 확인’을 눌러 다시 시도하세요.",
  folderMissing: (name) => `‘${name}’ 폴더를 찾을 수 없습니다. 외장 디스크라면 연결한 뒤 다시 시도하세요.`,
  folderEmpty: (name) => `‘${name}’에 사진이 없습니다. 사진이 들어 있는 폴더인지 확인하세요.`,
  stopped: "분석을 멈췄습니다. ‘새 사진 확인’을 누르면 이어서 분석합니다.",
  folderFailed: "폴더를 열지 못했습니다. 다른 폴더를 골라 보세요.",
  blocked: (names) => `‘${names.join("’, ‘")}’ 폴더를 볼 수 있도록 허용해야 새 사진을 확인할 수 있습니다.`,
  copied: (_, n, folder) => `${n}장을 ‘${folder}’ 폴더에 복사했습니다.`,
  copyMissing: (_, n) => ` 원본을 찾을 수 없는 ${n}장은 제외했습니다.`,
  copyFailed: "사진을 복사하지 못했습니다. 저장 공간이 충분하고 쓸 수 있는 폴더인지 확인하세요.",
};

const en = {
  title: "Describe what you remember.<br />Find that photo.",
  lead: "Search the way you talk, like “a dog running on the beach”. Your photos are analyzed only on this computer.",
  pickFirst: "Choose a photo folder",
  unsupported: 'This browser can’t open folders. Use Chrome or Edge on a computer, or get the <a href="../">Mac or Windows app</a>.',
  offlineTitle: "No internet",
  offlineText: "The app blocks all of its own internet access. It works the same with Wi-Fi turned off.",
  noUploadTitle: "No uploads",
  noUploadText: "Nothing here can send your photos anywhere. Once the AI is downloaded, it works offline too.",
  firstTimeTitle: "First time only",
  firstTimeText: "The AI is a download of about 530 MB, so start on Wi-Fi.",
  oftenTitle: "Using it often?",
  oftenText: 'The <a href="../">Mac and Windows app</a> is handier, and blocks the internet completely.',
  originalsTitle: "Originals stay untouched",
  originalsText: "Photos are only read, never moved or deleted.",
  macPhotosTitle: "Photos app on Mac",
  macPhotosText: "In Photos, use <b>File &gt; Export</b> to save pictures to a folder, then choose that folder.",

  searchPlaceholder: "What are you looking for?",
  searchLabel: "Search photos",
  rescan: "Check for new photos",
  manage: "Folders",
  stop: "Stop",
  photos: "Photos",
  clearPicked: "Clear selection",
  copyPicked: "Copy selected photos",
  pickedCount: (_, n) => `${n} selected`,
  searching: (query) => `Searching for “${query}”`,
  ranked: (n, text) => `${count(n, text)}, best match first`,
  recent: (n, text) => `${count(n, text)}, newest first`,
  similarTo: (name) => `Similar to ${name} ✕`,
  empty: "No photos analyzed yet. Press “Check for new photos” to start.",
  open: (name) => `View ${name}`,
  select: (name) => `Select ${name}`,

  viewer: "Photo viewer",
  previous: "Previous",
  next: "Next",
  findSimilar: "Find similar photos",
  revealMac: "Show in Finder",
  revealOther: "Show in folder",
  copyPhoto: "Copy photo",
  close: "Close",
  noOriginal: "Showing a small version because the original can’t be opened. Check whether the file was moved or an external drive is disconnected.",

  foldersHint: "Removing a folder from this list doesn’t delete any photos from your computer.",
  addFolder: "Add folder",
  folderCount: (name, n, text) => `${name} (${count(n, text)})`,
  removeFolder: "Remove from list",
  removeFolderNamed: (name) => `Remove ${name} from list`,
  skipped: (n, text) => `${count(n, text)} couldn’t be opened`,
  pickTitle: "Choose a photo folder",
  pickButton: "Use this folder",
  copyTitle: "Choose where to copy the photos",
  copyButton: "Copy here",

  downloading: (mb, total) => `Getting the AI ready. ${mb} MB of about ${total} MB (first time only)`,
  starting: "Starting the AI",
  scanning: (name) => `Looking for photos in “${name}”`,
  analyzing: (done, total, left) => `Analyzing photos. ${done} of ${total}${left ? `, ${left} left` : ""}`,
  underMinute: "less than a minute",
  minutes: (m) => `about ${m} min`,
  hours: (h, m) => `about ${h} hr ${m} min`,

  downloadFailed: "The AI couldn’t be downloaded. Check your internet connection and free space, then press “Check for new photos”.",
  startFailed: "The AI couldn’t start. Restart the app, and reinstall it if that doesn’t help.",
  searchFailedWeb: "Search isn’t available because the AI couldn’t start. Check your internet connection and search again.",
  searchFailedApp: "Search isn’t available because the AI couldn’t start. Please restart the app.",
  diskFull: "Analysis stopped because the disk is full. Free up some space, then press “Check for new photos”.",
  analyzeFailed: "The photos couldn’t be analyzed. Press “Check for new photos” to try again.",
  folderMissing: (name) => `The folder “${name}” can’t be found. If it’s on an external drive, connect it and try again.`,
  folderEmpty: (name) => `There are no photos in “${name}”. Check that it’s the right folder.`,
  stopped: "Analysis stopped. Press “Check for new photos” to continue.",
  folderFailed: "The folder couldn’t be opened. Try a different one.",
  blocked: (names) => `To check for new photos, allow access to “${names.join("”, “")}”.`,
  copied: (n, text, folder) => `Copied ${count(n, text)} to “${folder}”.`,
  copyMissing: (n, text) => ` Skipped ${count(n, text)} with a missing original.`,
  copyFailed: "The photos couldn’t be copied. Check that the folder is writable and has enough space.",
};

const ALL = { ko, en };
// 다운로드 페이지(site/index.html)에서 고른 언어를 웹 버전에서도 그대로 쓴다
const saved = localStorage.getItem("locallens-lang");

/** 고른 적이 없으면 컴퓨터 언어를 따른다. */
export let lang = ALL[saved] ? saved : navigator.language.startsWith("ko") ? "ko" : "en";
export let t = ALL[lang];

/** index.html에 적어 둔 이름을 지금 언어의 문구로 채운다. */
export function paintText() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll("[data-t]")) el.innerHTML = t[el.dataset.t];
  for (const el of document.querySelectorAll("[data-t-label]")) el.setAttribute("aria-label", t[el.dataset.tLabel]);
  for (const el of document.querySelectorAll("[data-t-placeholder]")) el.placeholder = t[el.dataset.tPlaceholder];
  for (const el of document.querySelectorAll("select.lang")) el.value = lang;
}

export function setLang(next) {
  lang = next;
  t = ALL[next];
  localStorage.setItem("locallens-lang", next);
  paintText();
}
