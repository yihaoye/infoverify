// ---------- Local model definitions, shared with the inference worker ----------
export const MODEL_CACHE_NAME = "infoverify-models";

export const LOCAL_MODELS = {
  // Scores how relevant a headline is to the claim. Apache-2.0.
  relevance: {
    repo: "Horizon-Labs/multilingual-reranker-small",
    revision: "71cee4be46041e0d204350b57189e5903fe735e1",
    files: { model: ["onnx/model_quantized.onnx", 268407694], tokenizer: ["tokenizer.json", 34363439], config: ["tokenizer_config.json", 46440] }
  },
  // Writes the main point of an English text in a sentence or two. Apache-2.0
  // (sshleifer/distilbart-cnn-12-6, converted for browsers).
  summary: {
    repo: "Xenova/distilbart-cnn-12-6",
    revision: "a6c58857723a89bde6162f7cd64a80fd644711f6",
    files: {
      encoder: ["onnx/encoder_model_quantized.onnx", 205100092],
      decoder: ["onnx/decoder_model_merged_quantized.onnx", 155102167],
      tokenizer: ["tokenizer.json", 2108614],
      config: ["tokenizer_config.json", 1335]
    }
  },
  // Outputs [entailment, neutral, contradiction]. MIT.
  stance: {
    repo: "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7",
    revision: "b5113eb38ab63efdd7f280f8c144ea8b13f978ce",
    files: { model: ["onnx/model_quantized.onnx", 338679133], tokenizer: ["tokenizer.json", 16316151], config: ["tokenizer_config.json", 467] }
  }
};

export function modelFiles(name) {
  const { repo, revision, files } = LOCAL_MODELS[name];
  return Object.entries(files).map(([role, [path, bytes]]) => ({
    role,
    bytes,
    url: `https://huggingface.co/${repo}/resolve/${revision}/${path}`
  }));
}
