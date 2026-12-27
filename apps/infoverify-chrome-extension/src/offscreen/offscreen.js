// ---------- Runs checks and downloads models in the background ----------
// Only chrome.runtime is available here: settings arrive with the check, and
// updates go to the background script, which stores and shows them.
import { googleNewsCacheTtlMs } from "../modules/constants.js";
import { reportError } from "../modules/logging.js";
import { formatError } from "../modules/utils.js";
import { normalizeResult, errorResult } from "../modules/normalize.js";
import { runLocalAnalysis } from "../modules/analysis.js";
import { downloadModels, isModelReady, removeOutdatedFiles, stopWorkers } from "../modules/local_models.js";
import { listImagesInWork, readImageText } from "../ocr/image_jobs.js";
import { runCloudAnalysis } from "../modules/cloud.js";

let idleTimer = 0;
let activeJobs = 0;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LIST_CHECKS") sendResponse([...controllers.keys(), ...listImagesInWork()]);
  const job = { RUN_CHECK: enqueue, STOP_CHECKS: stop, DOWNLOAD_MODELS: download, READ_IMAGE: readImageText }[message?.type];
  if (!job) return;
  sendResponse(true);
  void whileActive(() => job(message));
});

// The background script notices by this connection when the document ends early, for
// example because memory ran out. That script stops whenever it is idle, which ends the
// connection too, so it is opened again.
function stayConnected() {
  if (activeJobs === 0) return;
  chrome.runtime.connect({ name: "checks" }).onDisconnect.addListener(stayConnected);
}

// Closes the document some time after its last job, once the cached searches have
// expired too, to free the memory.
async function whileActive(job) {
  window.clearTimeout(idleTimer);
  activeJobs += 1;
  if (activeJobs === 1) stayConnected();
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
let isRunning = false;
const waiting = [];
// Of the waiting checks and the running one, by run id.
const controllers = new Map();
// One that hangs must not hold up the others.
const MAX_CHECK_MS = 3 * 60 * 1000;

// The user's own go before automatic ones.
function enqueue(check) {
  const controller = new AbortController();
  controllers.set(check.runId, controller);
  return new Promise((resolve) => {
    const firstAuto = check.isAuto ? -1 : waiting.findIndex((other) => other.check.isAuto);
    waiting.splice(firstAuto < 0 ? waiting.length : firstAuto, 0, { check, controller, resolve });
    if (!isRunning) void runWaiting();
  });
}

async function runWaiting() {
  isRunning = true;
  while (waiting.length > 0) {
    const { check, controller, resolve } = waiting.shift();
    if (!controller.signal.aborted) await run(check, controller.signal);
    if (controllers.get(check.runId) === controller) controllers.delete(check.runId);
    resolve();
  }
  isRunning = false;
}

function stop({ runIds }) {
  for (const runId of runIds) controllers.get(runId)?.abort();
}

// Rejects as soon as `signal` is aborted, also when the work itself no longer answers.
function untilAborted(work, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

async function run({ runId, mode, input, settings }, stopped) {
  const signal = AbortSignal.any([stopped, AbortSignal.timeout(MAX_CHECK_MS)]);
  const onUpdate = (change) => {
    if (!stopped.aborted && !isFinished) chrome.runtime.sendMessage({ type: "CHECK_UPDATE", runId, change }).catch(() => {});
  };
  // Work that was given up may still report something.
  let isFinished = false;
  onUpdate({ stage: "prepare" });
  let result;
  try {
    const work = mode === "cloud"
      ? runCloudAnalysis(input, settings, signal)
      : runLocalAnalysis(input, settings, signal, onUpdate);
    result = normalizeResult(await untilAborted(work, signal), mode);
  } catch (err) {
    if (stopped.aborted) return;
    // It may be the model that hangs, and the next check needs it.
    if (signal.aborted) stopWorkers(err);
    reportError("check failed", err, { input, mode });
    result = errorResult({ mode, message: formatError(err), needsSettings: err?.needsSettings });
  }
  onUpdate({ state: "done", result });
  isFinished = true;
}
