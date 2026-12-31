// ---------- Local model definitions, shared with the inference worker ----------
export const MODEL_CACHE_NAME = "infoverify-models";

export const LOCAL_MODELS = {
  // Scores how relevant a headline is to the claim. Reads English only. Apache-2.0. Compared
  // with others in tools/stance-eval.
  relevance: {
    repo: "cross-encoder/ms-marco-MiniLM-L6-v2",
    revision: "233902d25c440f23af6f7d6e94d2946bac0bee0a",
    files: { model: ["onnx/model_quint8_avx2.onnx", 23200716], tokenizer: ["tokenizer.json", 711396], config: ["tokenizer_config.json", 1330] }
  },
  // Outputs [entailment, neutral, contradiction]. Reads English only. Apache-2.0. The 8-bit
  // file is smaller but gives other answers than the original: see tools/stance-eval.
  stance: {
    repo: "onnx-community/deberta-base-long-nli",
    revision: "57429d1cbcaef7b8399c63a09f33921696c44931",
    files: { model: ["onnx/model_q4f16.onnx", 265545715], tokenizer: ["tokenizer.json", 8649131], config: ["tokenizer_config.json", 1476] }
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
