// ---------- Local model definitions, shared with the inference worker ----------
export const MODEL_CACHE_NAME = "infoverify-models";

export const LOCAL_MODELS = {
  // Scores how relevant a headline is to the claim. Apache-2.0.
  relevance: {
    repo: "Horizon-Labs/multilingual-reranker-small",
    revision: "71cee4be46041e0d204350b57189e5903fe735e1",
    files: { model: ["onnx/model_quantized.onnx", 268407694], tokenizer: ["tokenizer.json", 34363439], config: ["tokenizer_config.json", 46440] }
  },
  // Outputs [entailment, neutral, contradiction]. MIT.
  stance: {
    repo: "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7",
    revision: "b5113eb38ab63efdd7f280f8c144ea8b13f978ce",
    files: { model: ["onnx/model_quantized.onnx", 338679133], tokenizer: ["tokenizer.json", 16316151], config: ["tokenizer_config.json", 467] }
  },
  // Find the lines of text in an image, and read one line. Downloaded when first needed.
  // Apache-2.0. The configuration of the second has the list of characters.
  textFinder: {
    repo: "PaddlePaddle/PP-OCRv6_small_det_onnx",
    revision: "28fe5895c24fd108c19eb3e8479f4ab385fbfc62",
    files: { model: ["inference.onnx", 9880512] }
  },
  textReader: {
    repo: "PaddlePaddle/PP-OCRv6_small_rec_onnx",
    revision: "b8f84f0b80c529de40b4fbb3544b84fa7233a513",
    files: { model: ["inference.onnx", 21159378], config: ["inference.yml", 150579] }
  }
};

// Models that are only useful together count as one: they are downloaded, shown in Settings
// and deleted under one name, in this order. "news" compares articles with a text. Its first
// part is of use while the second is still on its way.
const PARTS = { news: ["relevance", "stance"], imageText: ["textFinder", "textReader"] };
export const MANAGED_MODELS = ["news", "imageText"];

export const partsOf = (name) => PARTS[name] ?? [name];

export const filesOf = (name) => partsOf(name).flatMap(modelFiles);

export const sizeOf = (name) => filesOf(name).reduce((sum, file) => sum + file.bytes, 0);

export function modelFiles(name) {
  const { repo, revision, files } = LOCAL_MODELS[name];
  return Object.entries(files).map(([role, [path, bytes]]) => ({
    role,
    bytes,
    url: `https://huggingface.co/${repo}/resolve/${revision}/${path}`
  }));
}
