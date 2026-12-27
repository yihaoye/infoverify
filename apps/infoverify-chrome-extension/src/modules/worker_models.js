// ---------- What the workers that run local models share ----------
import * as ort from "../vendor/ort.wasm.min.mjs";
import { MODEL_CACHE_NAME, modelFiles } from "./model_files.js";

ort.env.wasm.wasmPaths = new URL("../vendor/", import.meta.url).href;
// Threads need cross-origin isolation (set in the manifest); without it one is used.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.ceil(navigator.hardwareConcurrency / 2)) : 1;

export { ort };

const READERS = {
  onnx: async (response) => ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), { executionProviders: ["wasm"] }),
  json: (response) => response.json(),
  yml: (response) => response.text()
};

// The files of a downloaded model by their role; the model itself is ready to run.
export async function loadFiles(name) {
  const cache = await caches.open(MODEL_CACHE_NAME);
  const files = {};
  for (const { role, url } of modelFiles(name)) {
    const response = await cache.match(url);
    if (!response) throw new Error("The local model has not been downloaded.");
    files[role] = await READERS[url.split(".").at(-1)](response);
  }
  return files;
}

// Requests are handled in order; sessions cannot run concurrently.
export function answerInOrder(answer) {
  let queue = Promise.resolve();
  self.addEventListener("message", ({ data: { id, ...request } }) => {
    queue = queue.then(async () => {
      try {
        self.postMessage({ id, result: await answer(request) });
      } catch (err) {
        self.postMessage({ id, error: String(err?.message || err) });
      }
    });
  });
}
