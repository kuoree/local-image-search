// 한국어 모델을 받을 수 없는 곳에서는 영어 전용 시험 모델로 흐름만 확인한다
export const QUERIES = process.env.ENGLISH_ONLY
  ? { "a photo of a cat": "IMG_0001.jpg", "a cup of coffee": "IMG_0002.JPG", "a rocket launch": "IMG_0003.heic", "stars and galaxies": "IMG_0004.jpg", "ancient coins": "IMG_0005.png" }
  : {
    "고양이": "IMG_0001.jpg", "카메라를 보는 줄무늬 고양이": "IMG_0001.jpg",
    "커피 한 잔": "IMG_0002.JPG", "숟가락이 놓인 커피": "IMG_0002.JPG",
    "로켓 발사": "IMG_0003.heic", "발사대에 서 있는 로켓": "IMG_0003.heic",
    "별과 은하": "IMG_0004.jpg", "밤하늘 별": "IMG_0004.jpg", "우주": "IMG_0004.jpg",
    "오래된 동전": "IMG_0005.png", "동전 여러 개": "IMG_0005.png", "a cup of coffee": "IMG_0002.JPG",
  };
