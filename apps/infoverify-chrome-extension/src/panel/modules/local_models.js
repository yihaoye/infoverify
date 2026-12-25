// ---------- On-device models: download, storage, and scoring ----------
// Model files are data, fetched once from Hugging Face into Cache Storage and
// read from there afterwards. Revisions are pinned: the thresholds in
// judgement.js were fitted to exactly these weights.
import { LOCAL_MODELS, MODEL_CACHE_NAME, modelFiles } from "./model_files.js";

// The worker holds hundreds of MB once a model is loaded; drop it when unused.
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

let worker = null;
let idleTimer = 0;
let nextId = 0;
const pending = new Map();

function stopWorker(error) {
  worker?.terminate();
  worker = null;
  for (const { reject } of pending.values()) reject(error);
  pending.clear();
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./inference_worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("message", ({ data }) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.logits);
  });
  worker.addEventListener("error", (event) => stopWorker(new Error(event.message || "Local model worker failed")));
  return worker;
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
export async function scorePairs(name, pairs, signal) {
  signal?.throwIfAborted();
  window.clearTimeout(idleTimer);
  const id = nextId;
  nextId += 1;
  try {
    const logits = await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      getWorker().postMessage({ id, name, pairs });
    });
    signal?.throwIfAborted();
    return logits;
  } finally {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (pending.size === 0) stopWorker(new Error("idle"));
    }, WORKER_IDLE_MS);
  }
}
