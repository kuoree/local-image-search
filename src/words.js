// 번역기가 자주 틀리거나 사진 검색에서 많이 쓰는 말. 잘못 찾는 단어가 있으면 여기에 추가한다.
const WORDS = {
  셀카: "selfie", 셀피: "selfie", 인생네컷: "photo booth strip", 증명사진: "ID photo", 단체사진: "group photo",
  노을: "sunset", 일몰: "sunset", 일출: "sunrise", 하늘: "sky", 벚꽃: "cherry blossoms", 단풍: "autumn leaves",
  야경: "city night view", 한복: "hanbok, Korean traditional dress",
  "화면 캡처": "screenshot", 화면캡처: "screenshot", 캡처: "screenshot", 캡쳐: "screenshot", 스크린샷: "screenshot", 스샷: "screenshot",
  신분증: "ID card", 명함: "business card", 영수증: "receipt", 메뉴판: "restaurant menu", 손글씨: "handwriting", 필기: "handwritten notes",
  케이크: "cake", 초코: "chocolate", 딸기: "strawberries", 치킨: "fried chicken", 라면: "ramen", 삼겹살: "grilled pork belly",
  고기: "meat", 김밥: "gimbap", 떡볶이: "tteokbokki", 김치찌개: "kimchi stew", 된장찌개: "soybean paste stew", 비빔밥: "bibimbap", 냉면: "cold noodles",
  편의점: "convenience store", 놀이공원: "amusement park", 노래방: "karaoke room",
  멍멍이: "dog", 댕댕이: "dog", 냥이: "cat", 짤: "meme",
};

const KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);
const HANGUL = /[가-힣]/;

export const isKorean = (text) => HANGUL.test(text);

/** 검색어 전체가 사전에 있으면 그 뜻을, 아니면 null을 돌려준다. */
export const lookup = (text) => WORDS[text] ?? null;

/** 검색어 안에 들어 있는 사전 단어의 뜻을 모은다. "친구랑 찍은 셀카" → ["selfie"] */
export function findWords(text) {
  const hits = KEYS.filter((k) => new RegExp(`(^|\\s)${k}(?=$|\\s|[을를이가은는과와의에랑])`).test(text));
  return hits.filter((k, i) => !hits.slice(0, i).some((longer) => longer.includes(k))).map((k) => WORDS[k]);
}
