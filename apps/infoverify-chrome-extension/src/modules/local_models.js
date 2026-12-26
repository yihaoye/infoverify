// ---------- On-device models: download, storage, and scoring ----------
// Model files are data, fetched once from Hugging Face into Cache Storage and
// read from there afterwards. Revisions are pinned: the thresholds in
// judgement.js were fitted to exactly these weights.
import { LOCAL_MODELS, MODEL_CACHE_NAME, modelFiles } from "./model_files.js";

// A worker holds hundreds of MB once a model is loaded; drop it when unused.
const WORKER_IDLE_MS = 5 * 60 * 1000;

export function modelSizeMB(names) {
  const bytes = names.flatMap(modelFiles).reduce((sum, file) => sum + file.bytes, 0);
  return Math.round(bytes / 1e6);
}

async function missingFiles(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  const stored = await Promise.all(modelFiles(name).map((file) => cache.match(file.url)));
  return modelFiles(name).filter((_, index) => !stored[index]);
}

export async function isModelReady(name) {
  try {
    return (await missingFiles(name)).length === 0;
  } catch {
    return false;
  }
}

// Downloads whatever is missing of `names`. `onProgress` receives an integer
// percentage. A file is stored only once it arrived completely, so an
// interrupted download never leaves a broken model behind.
export async function downloadModels(names, { onProgress } = {}) {
  const files = (await Promise.all(names.map(missingFiles))).flat();
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const cache = await caches.open(MODEL_CACHE_NAME);
  // Asks Chrome not to evict the models when disk space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  let received = 0;
  for (const file of files) {
    const response = await fetch(file.url, { credentials: "omit", referrerPolicy: "no-referrer" });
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
  }
  await removeOutdatedFiles(cache);
}

// Files of earlier model versions would otherwise stay on disk forever.
async function removeOutdatedFiles(cache) {
  const current = new Set(Object.keys(LOCAL_MODELS).flatMap(modelFiles).map((file) => file.url));
  for (const request of await cache.keys()) {
    if (!current.has(request.url)) await cache.delete(request);
  }
}

// One worker per model, so that a slow one does not hold up the others.
const workers = new Map();
let nextId = 0;

function stopWorker(name, error) {
  const { worker, pending, idleTimer } = workers.get(name);
  workers.delete(name);
  window.clearTimeout(idleTimer);
  worker.terminate();
  for (const { reject } of pending.values()) reject(error);
}

function getWorker(name) {
  if (workers.has(name)) return workers.get(name);
  const worker = new Worker(new URL("./inference_worker.js", import.meta.url), { type: "module" });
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

async function askWorker(name, request, signal) {
  signal?.throwIfAborted();
  const entry = getWorker(name);
  window.clearTimeout(entry.idleTimer);
  const id = nextId;
  nextId += 1;
  try {
    const result = await new Promise((resolve, reject) => {
      entry.pending.set(id, { resolve, reject });
      entry.worker.postMessage({ id, name, ...request });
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

// Loads a model ahead of its first use.
export function preloadModel(name) {
  scorePairs(name, []).catch(() => {});
}

export async function deleteModel(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  await Promise.all(modelFiles(name).map((file) => cache.delete(file.url)));
}

// Raw model outputs for `pairs` of [first, second] texts, one array per pair.
export function scorePairs(name, pairs, signal) {
  return askWorker(name, { pairs }, signal);
}

// Up to `sentences` sentences on what `text` is about.
export function summarizeText(text, sentences, signal) {
  return askWorker("summary", { text, sentences }, signal);
}
