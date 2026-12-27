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

let idleTimer = 0;
let activeJobs = 0;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const job = { RUN_CHECK: enqueue, STOP_CHECKS: stop, DOWNLOAD_MODELS: download }[message?.type];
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

// One at a time: they share the on-device model, so two at once would both be slow.
let checks = Promise.resolve();
// Of the waiting checks and the running one, by run id.
const controllers = new Map();
// One that hangs must not hold up the others.
const MAX_CHECK_MS = 3 * 60 * 1000;

function enqueue(check) {
  const controller = new AbortController();
  controllers.set(check.runId, controller);
  checks = checks.then(async () => {
    if (!controller.signal.aborted) await run(check, controller.signal);
    if (controllers.get(check.runId) === controller) controllers.delete(check.runId);
  });
  return checks;
}

function stop({ runIds }) {
  for (const runId of runIds) controllers.get(runId)?.abort();
}

async function run({ runId, mode, input, settings }, stopped) {
  const signal = AbortSignal.any([stopped, AbortSignal.timeout(MAX_CHECK_MS)]);
  const onUpdate = (change) => {
    if (!stopped.aborted) chrome.runtime.sendMessage({ type: "CHECK_UPDATE", runId, change }).catch(() => {});
  };
  onUpdate({ stage: "prepare" });
  let result;
  try {
    const payload = mode === "cloud"
      ? await runCloudAnalysis(input, settings, signal)
      : await runLocalAnalysis(input, settings, signal, onUpdate);
    result = normalizeResult(payload, mode);
  } catch (err) {
    if (stopped.aborted) return;
    reportError("check failed", err, { input, mode });
    result = errorResult({ mode, message: formatError(err), needsSettings: err?.needsSettings });
  }
  onUpdate({ state: "done", result });
}
