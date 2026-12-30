// 앱에 넣거나(scripts/models.js) 웹에서 내려받을(src/worker.js) AI 모델.
// 모델을 바꾸면 기존 분석 결과와 섞이지 않도록 store.js의 DB_NAME도 함께 바꿔야 한다.
export const MODELS = {
  // 사진과 글을 비교하는 모델 (Google SigLIP 2, Apache-2.0)
  search: {
    repo: "onnx-community/siglip2-base-patch16-224-ONNX",
    revision: "ba1f3b0843f24bc5417d38e19c37b287d719b2f4",
    files: ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/text_model_quantized.onnx", "onnx/vision_model_quantized.onnx"],
  },
  // 한국어 검색어를 영어로 옮기는 모델 (Helsinki-NLP opus-mt-ko-en, Apache-2.0)
  "ko-en": {
    repo: "Xenova/opus-mt-ko-en",
    revision: "d9fa1ac6008242100fecb4fff9b0a5917a1be81f",
    files: ["config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"],
  },
};
export const TOTAL_MB = 530;
