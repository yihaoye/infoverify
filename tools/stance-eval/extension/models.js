// Revisions are pinned so a rerun measures the same weights.
export const MODELS = [
  {
    id: "onnx-community/multilingual-MiniLMv2-L6-mnli-xnli-ONNX",
    revision: "ca5daf3d11b6c4b3143b1f4602a2edfb64c3ad7e",
    dtype: "q8",
    inputs: ["original", "english"]
  },
  {
    id: "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7",
    revision: "b5113eb38ab63efdd7f280f8c144ea8b13f978ce",
    dtype: "q8",
    inputs: ["original", "english"]
  },
  {
    id: "Xenova/nli-deberta-v3-xsmall",
    revision: "2a4f614a701367a02d51389039afc998faeda637",
    dtype: "q8",
    inputs: ["english"]
  },
  {
    // English only, but also trained on FEVER, a claim verification dataset.
    id: "Xenova/DeBERTa-v3-base-mnli-fever-anli",
    revision: "72a1ce83a0144efaf828b3c3844320a61197a53d",
    dtype: "q8",
    inputs: ["english"]
  }
];
