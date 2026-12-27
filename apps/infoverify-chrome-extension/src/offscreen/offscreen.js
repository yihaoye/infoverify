// ---------- Runs checks and downloads models in the background ----------
// Only chrome.runtime is available here: settings arrive with the check, and
// updates go to the background script, which stores and shows them.
import { googleNewsCacheTtlMs } from "../modules/constants.js";
import { reportError } from "../modules/logging.js";
import { formatError } from "../modules/utils.js";
import { normalizeResult, errorResult } from "../modules/normalize.js";
import { runLocalAnalysis } from "../modules/analysis.js";
import { downloadModels, isModelReady, removeOutdatedFiles } from "../modules/local_models.js";
import { runCloudAnalysis } from "../modules/cloud.js";

let controller = null;
let idleTimer = 0;
let activeJobs = 0;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const job = { RUN_CHECK: run, DOWNLOAD_MODELS: download }[message?.type];
  if (!job) return;
  sendResponse(true);
  void whileActive(() => job(message));
});

// Closes the document some time after its last job, once the cached searches have
// expired too, to free the memory.
async function whileActive(job) {
  window.clearTimeout(idleTimer);
  activeJobs += 1;
  try {
    await job();
  } finally {
    activeJobs -= 1;
    if (activeJobs === 0) idleTimer = window.setTimeout(() => window.close(), googleNewsCacheTtlMs);
  }
}

// ---------- Downloads ----------
// One at a time: a request that comes while one runs finds nothing left to do.
let downloads = Promise.resolve();

function download({ names }) {
  downloads = downloads.then(async () => {
    const ready = await Promise.all(names.map(isModelReady));
    const missing = names.filter((_, index) => !ready[index]);
    if (missing.length === 0) {
      await removeOutdatedFiles().catch((err) => reportError("model cleanup", err));
      return;
    }
    let percent = 0;
    const report = (state) => chrome.runtime.sendMessage({ type: "MODEL_DOWNLOAD", download: { state, percent } }).catch(() => {});
    report("running");
    try {
      await downloadModels(missing, {
        onProgress: (value) => {
          if (value === percent) return;
          percent = value;
          report("running");
        }
      });
      await removeOutdatedFiles();
      report("done");
    } catch (err) {
      reportError("model download", err);
      report("failed");
    }
  });
  return downloads;
}

// ---------- Checks ----------

// A new check replaces the running one.
async function run({ runId, mode, input, settings }) {
  controller?.abort();
  const { signal } = controller = new AbortController();
  const onUpdate = (change) => {
    if (!signal.aborted) chrome.runtime.sendMessage({ type: "CHECK_UPDATE", runId, change }).catch(() => {});
  };
  let result;
  try {
    const payload = mode === "cloud"
      ? await runCloudAnalysis(input, settings, signal)
      : await runLocalAnalysis(input, settings, signal, onUpdate);
    result = normalizeResult(payload, mode);
  } catch (err) {
    if (signal.aborted) return;
    reportError("check failed", err, { input, mode });
    result = errorResult({ mode, message: formatError(err), needsSettings: err?.needsSettings });
  }
  if (signal.aborted) return;
  onUpdate({ state: "done", result });
}
