// ---------- Worker that runs the local models, so the page stays responsive ----------
import * as ort from "../vendor/ort.wasm.min.mjs";
import { Tokenizer } from "../vendor/tokenizers.min.mjs";
import { splitSentences } from "./keywords.js";
import { MODEL_CACHE_NAME, modelFiles } from "./model_files.js";

const MAX_TOKENS = 512;

ort.env.wasm.wasmPaths = new URL("../vendor/", import.meta.url).href;
// Threads need cross-origin isolation (set in the manifest); without it one is used.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.ceil(navigator.hardwareConcurrency / 2)) : 1;

const models = new Map();

async function createSession(response) {
  return ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), { executionProviders: ["wasm"] });
}

async function loadModel(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  const files = {};
  for (const { role, url } of modelFiles(name)) {
    const response = await cache.match(url);
    if (!response) throw new Error("The local model has not been downloaded.");
    files[role] = url.endsWith(".onnx") ? await createSession(response) : await response.json();
  }
  const { tokenizer, config, ...sessions } = files;
  return { tokenizer: new Tokenizer(tokenizer, config), ...sessions };
}

function getModel(name) {
  if (!models.has(name)) {
    const loading = loadModel(name);
    // A failed load must not be remembered, or a retry could never succeed.
    loading.catch(() => models.delete(name));
    models.set(name, loading);
  }
  return models.get(name);
}

const idTensor = (ids) => new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);

// Drops tokens from the longer text until the pair fits, keeping both readable.
function encodePair(tokenizer, first, second) {
  let encoded = tokenizer.encode(first, { text_pair: second });
  while (encoded.ids.length > MAX_TOKENS) {
    const keep = (MAX_TOKENS / encoded.ids.length) * 0.95;
    if (first.length >= second.length) first = first.slice(0, Math.floor(first.length * keep));
    else second = second.slice(0, Math.floor(second.length * keep));
    encoded = tokenizer.encode(first, { text_pair: second });
  }
  return encoded.ids;
}

// One pair at a time: the 8-bit models give slightly different results when
// batched, so a score would depend on which other headlines were found.
async function score(name, pairs) {
  const { tokenizer, model: session } = await getModel(name);
  const results = [];
  for (const [first, second] of pairs) {
    const ids = encodePair(tokenizer, first, second);
    const output = await session.run({ input_ids: idTensor(ids), attention_mask: idTensor(ids.map(() => 1)) });
    results.push(Array.from(output[session.outputNames[0]].data));
  }
  return results;
}

// ---------- Writing a summary ----------
// Settings of the BART summary models (config.json, generation_config.json).
// Without the leading space the summaries are clearly worse.
const TEXT_PREFIX = " ";
const START_TOKEN = 2;
const FIRST_TOKEN = 0;
const END_TOKEN = 2;
const NO_REPEAT_TOKENS = 3;
const MAX_SUMMARY_TOKENS = 56;

// The most likely next token that does not repeat three tokens in a row.
function pickToken(logits, written) {
  const banned = new Set();
  const last = written.slice(1 - NO_REPEAT_TOKENS);
  for (let i = 0; i + NO_REPEAT_TOKENS <= written.length; i += 1) {
    if (last.every((token, offset) => written[i + offset] === token)) banned.add(written[i + NO_REPEAT_TOKENS - 1]);
  }
  let best = -1;
  for (let token = 0; token < logits.length; token += 1) {
    if ((best < 0 || logits[token] > logits[best]) && !banned.has(token)) best = token;
  }
  return best;
}

// The first `sentences` sentences of a summary. Stops once the next one begins,
// which saves the time for the rest.
async function summarize(name, text, sentences) {
  const { tokenizer, encoder, decoder } = await getModel(name);
  const all = tokenizer.encode(TEXT_PREFIX + text).ids;
  const ids = all.length > MAX_TOKENS ? [...all.slice(0, MAX_TOKENS - 1), END_TOKEN] : all;
  const mask = idTensor(ids.map(() => 1));
  const { last_hidden_state: encoded } = await encoder.run({ input_ids: idTensor(ids), attention_mask: mask });

  // What the decoder computed for earlier tokens, so that each step reads one token.
  const past = {};
  for (const input of decoder.inputNames.filter((input) => input.startsWith("past_key_values"))) {
    past[input] = new ort.Tensor("float32", new Float32Array(0), [1, 16, 0, 64]);
  }
  const written = [START_TOKEN];
  let next = START_TOKEN;
  let summary = "";
  while (written.length < MAX_SUMMARY_TOKENS) {
    const isFirst = written.length === 1;
    const output = await decoder.run({
      input_ids: idTensor([next]),
      encoder_attention_mask: mask,
      encoder_hidden_states: encoded,
      use_cache_branch: new ort.Tensor("bool", [!isFirst], [1]),
      ...past
    });
    for (const input of Object.keys(past)) {
      // The encoder part is computed in the first step only.
      if (isFirst || !input.includes(".encoder.")) past[input] = output[input.replace("past_key_values", "present")];
    }
    next = isFirst ? FIRST_TOKEN : pickToken(output.logits.data, written);
    if (next === END_TOKEN) break;
    written.push(next);
    summary = tokenizer.decode(written, { skip_special_tokens: true });
    if (splitSentences(summary).length > sentences) break;
  }
  return splitSentences(summary).slice(0, sentences);
}

// Requests are handled in order; sessions cannot run concurrently.
let queue = Promise.resolve();
self.addEventListener("message", ({ data: { id, name, pairs, text, sentences } }) => {
  queue = queue.then(async () => {
    try {
      self.postMessage({ id, result: pairs ? await score(name, pairs) : await summarize(name, text, sentences) });
    } catch (err) {
      self.postMessage({ id, error: String(err?.message || err) });
    }
  });
});
