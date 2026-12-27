// ---------- Worker that runs the local models, so the page stays responsive ----------
import * as ort from "../vendor/ort.wasm.min.mjs";
import { Tokenizer } from "../vendor/tokenizers.min.mjs";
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

// Requests are handled in order; sessions cannot run concurrently.
let queue = Promise.resolve();
self.addEventListener("message", ({ data: { id, name, pairs } }) => {
  queue = queue.then(async () => {
    try {
      self.postMessage({ id, result: await score(name, pairs) });
    } catch (err) {
      self.postMessage({ id, error: String(err?.message || err) });
    }
  });
});
