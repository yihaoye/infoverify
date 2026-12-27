// ---------- Downloads and deletes models, in the offscreen document ----------
import { reportError } from "../modules/logging.js";
import { partsOf } from "../modules/model_files.js";
import { deleteModel, downloadModel, isModelReady, stopWorker } from "../modules/local_models.js";

// Work on the same model happens in order; different models do not wait for each other.
const lines = new Map();
function inLine(name, work) {
  const result = (lines.get(name) ?? Promise.resolve()).then(work);
  lines.set(name, result.catch(() => {}));
  return result;
}

// By model: { controller, listeners, promise }.
const downloads = new Map();
export const listDownloads = () => [...downloads.keys()];

// `state`: "running", "done", "failed" or "deleted".
const report = (name, state, percent = 0) => chrome.runtime.sendMessage({ type: "MODEL_DOWNLOAD", name, download: { state, percent } }).catch(() => {});

// Joins a download that runs already. Rejects when it fails or is cancelled.
export function fetchModel(name, onProgress) {
  let download = downloads.get(name);
  if (!download) {
    download = { controller: new AbortController(), listeners: new Set() };
    downloads.set(name, download);
    download.promise = inLine(name, () => run(name, download));
  }
  if (onProgress) download.listeners.add(onProgress);
  return download.promise;
}

async function run(name, download) {
  const { controller: { signal }, listeners } = download;
  let percent = 0;
  try {
    signal.throwIfAborted();
    if (await isModelReady(name)) return;
    report(name, "running");
    await downloadModel(name, {
      signal,
      onProgress: (value) => {
        if (value === percent || signal.aborted) return;
        percent = value;
        report(name, "running", percent);
        listeners.forEach((listener) => listener(percent));
      }
    });
    report(name, "done", 100);
  } catch (err) {
    // The user cancelled it; removeModel says so.
    if (!signal.aborted) {
      reportError("model download", err);
      report(name, "failed", percent);
    }
    throw err;
  } finally {
    if (downloads.get(name) === download) downloads.delete(name);
  }
}

// Also cancels a download, with the files that had arrived.
export function removeModel(name) {
  downloads.get(name)?.controller.abort();
  downloads.delete(name);
  return inLine(name, async () => {
    // A check that is using it goes on without it.
    for (const worker of [name, ...partsOf(name)]) stopWorker(worker, new Error("The model was deleted."));
    await deleteModel(name);
    report(name, "deleted");
  });
}
