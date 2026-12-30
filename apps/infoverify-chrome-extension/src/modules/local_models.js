// ---------- On-device models: download, storage, and scoring ----------
// Model files are data, fetched once from Hugging Face into Cache Storage and
// read from there afterwards. Revisions are pinned: the thresholds in
// judgement.js were fitted to exactly these weights.
import { LOCAL_MODELS, MODEL_CACHE_NAME, filesOf, modelFiles } from "./model_files.js";

// A worker holds hundreds of MB once a model is loaded; drop it when unused. Loading it again
// takes about a second, next to the search.
const WORKER_IDLE_MS = 2 * 60 * 1000;

async function missingFiles(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  const stored = await Promise.all(filesOf(name).map((file) => cache.match(file.url)));
  return filesOf(name).filter((_, index) => !stored[index]);
}

export async function isModelReady(name) {
  try {
    return (await missingFiles(name)).length === 0;
  } catch {
    return false;
  }
}

// Downloads whatever is missing of a model. `onProgress` receives an integer
// percentage. A file is stored only once it arrived completely, so an
// interrupted download never leaves a broken model behind.
export async function downloadModel(name, { signal, onProgress } = {}) {
  const files = await missingFiles(name);
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const cache = await caches.open(MODEL_CACHE_NAME);
  // Asks Chrome not to evict the models when disk space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  let received = 0;
  for (const file of files) {
    const response = await fetch(file.url, { credentials: "omit", referrerPolicy: "no-referrer", signal });
    if (!response.ok || !response.body) throw new Error(`Model download failed: HTTP ${response.status}`);
    let fileBytes = 0;
    const counted = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        fileBytes += chunk.byteLength;
        received += chunk.byteLength;
        onProgress?.(Math.min(100, Math.floor((received / total) * 100)));
        controller.enqueue(chunk);
      },
      flush() {
        if (fileBytes !== file.bytes) throw new Error("Model download was incomplete");
      }
    }));
    await cache.put(file.url, new Response(counted));
    signal?.throwIfAborted();
  }
}

// Files of earlier model versions, and of models no longer used, would otherwise stay
// on disk forever.
export async function removeOutdatedFiles() {
  const cache = await caches.open(MODEL_CACHE_NAME);
  const current = new Set(Object.keys(LOCAL_MODELS).flatMap(modelFiles).map((file) => file.url));
  for (const request of await cache.keys()) {
    if (!current.has(request.url)) await cache.delete(request);
  }
}

// One worker per model, so that a slow one does not hold up the others. The two models that
// read images work together, in one.
const WORKER_FILES = { imageText: "../ocr/ocr_worker.js" };
const workers = new Map();
let nextId = 0;

export function stopWorker(name, error) {
  if (!workers.has(name)) return;
  const { worker, pending, idleTimer } = workers.get(name);
  workers.delete(name);
  window.clearTimeout(idleTimer);
  worker.terminate();
  for (const { reject } of pending.values()) reject(error);
}

function getWorker(name) {
  if (workers.has(name)) return workers.get(name);
  const worker = new Worker(new URL(WORKER_FILES[name] || "./inference_worker.js", import.meta.url), { type: "module" });
  const entry = { worker, pending: new Map(), idleTimer: 0 };
  worker.addEventListener("message", ({ data }) => {
    const request = entry.pending.get(data.id);
    entry.pending.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.result);
  });
  worker.addEventListener("error", (event) => stopWorker(name, new Error(event.message || "Local model worker failed")));
  workers.set(name, entry);
  return entry;
}

export async function askWorker(name, input, signal) {
  signal?.throwIfAborted();
  const entry = getWorker(name);
  window.clearTimeout(entry.idleTimer);
  const id = nextId;
  nextId += 1;
  try {
    const result = await new Promise((resolve, reject) => {
      entry.pending.set(id, { resolve, reject });
      entry.worker.postMessage({ id, name, input });
    });
    signal?.throwIfAborted();
    return result;
  } finally {
    window.clearTimeout(entry.idleTimer);
    if (workers.get(name) === entry && entry.pending.size === 0) {
      entry.idleTimer = window.setTimeout(() => stopWorker(name, new Error("idle")), WORKER_IDLE_MS);
    }
  }
}

// For a model that no longer answers: its next use starts a new worker.
export function stopWorkers(error) {
  for (const name of [...workers.keys()]) stopWorker(name, error);
}

// Loads a model ahead of its first use.
export function preloadModel(name) {
  scorePairs(name, []).catch(() => {});
}

export async function deleteModel(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  await Promise.all(filesOf(name).map((file) => cache.delete(file.url)));
}

// Raw model outputs for `pairs` of [first, second] texts, one array per pair. One check
// compares some pairs more than once, so the outputs are remembered.
const outputs = new Map();
const MAX_OUTPUTS = 5000;

export async function scorePairs(name, pairs, signal) {
  const keys = pairs.map((pair) => JSON.stringify([name, ...pair]));
  const missing = [...new Map(keys.map((key, index) => [key, pairs[index]]))].filter(([key]) => !outputs.has(key));
  const known = new Map(keys.map((key) => [key, outputs.get(key)]));
  // An empty request only loads the model.
  if (missing.length > 0 || pairs.length === 0) {
    const added = await askWorker(name, missing.map(([, pair]) => pair), signal);
    if (outputs.size + added.length > MAX_OUTPUTS) outputs.clear();
    missing.forEach(([key], index) => {
      outputs.set(key, added[index]);
      known.set(key, added[index]);
    });
  }
  return keys.map((key) => known.get(key));
}
