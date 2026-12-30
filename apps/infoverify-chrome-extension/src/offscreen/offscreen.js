// ---------- Runs checks and downloads models in the background ----------
// Only chrome.runtime is available here: settings arrive with the check, and
// updates go to the background script, which stores and shows them.
import { isByline } from "../auto/byline.js";
import { chooseTranslated } from "../auto/choose.js";
import { googleNewsCacheTtlMs } from "../modules/constants.js";
import { reportError } from "../modules/logging.js";
import { formatError } from "../modules/utils.js";
import { failedResult } from "../modules/outcome.js";
import { runAnalysis } from "../modules/analysis.js";
import { stopWorkers } from "../modules/local_models.js";
import { fetchModel, listDownloads, removeModel } from "./model_jobs.js";
import { listImagesInWork, readImageText } from "../ocr/image_jobs.js";

let idleTimer = 0;
let activeJobs = 0;

// What automatic checks ask. Only this document can translate.
const answers = {
  CHOOSE: ({ paragraphs }) => chooseTranslated(paragraphs),
  IS_BYLINE: async ({ text }) => ({ isByline: await isByline(text) })
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LIST_CHECKS") sendResponse([...controllers.keys(), ...listImagesInWork()]);
  if (message?.type === "LIST_DOWNLOADS") sendResponse(listDownloads());
  const answer = answers[message?.type];
  if (answer) {
    void whileActive(async () => sendResponse(await answer(message)));
    return true;
  }
  const job = {
    RUN_CHECK: enqueue,
    STOP_CHECKS: stop,
    DOWNLOAD_MODEL: ({ name }) => fetchModel(name).catch(() => {}),
    DELETE_MODEL: ({ name }) => removeModel(name),
    READ_IMAGE: readImageText
  }[message?.type];
  if (!job) return;
  sendResponse(true);
  void whileActive(() => job(message));
});

// The background script notices by this connection when the document ends early, for
// example because memory ran out. That script stops whenever it is idle, which ends the
// connection too, so it is opened again.
let connection = null;
function stayConnected() {
  if (activeJobs === 0 || connection) return;
  connection = chrome.runtime.connect({ name: "checks" });
  connection.onDisconnect.addListener(() => {
    connection = null;
    stayConnected();
  });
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

async function run({ runId, input, settings }, stopped) {
  const signal = AbortSignal.any([stopped, AbortSignal.timeout(MAX_CHECK_MS)]);
  const onUpdate = (change) => {
    if (!stopped.aborted && !isFinished) chrome.runtime.sendMessage({ type: "CHECK_UPDATE", runId, change }).catch(() => {});
  };
  // Work that was given up may still report something.
  let isFinished = false;
  onUpdate({ stage: "prepare" });
  let result;
  try {
    result = await untilAborted(runAnalysis(input, settings, signal, onUpdate), signal);
  } catch (err) {
    if (stopped.aborted) return;
    // It may be the model that hangs, and the next check needs it.
    if (signal.aborted) stopWorkers(err);
    reportError("check failed", err, { input });
    result = failedResult(formatError(err));
  }
  onUpdate({ state: "done", result });
  isFinished = true;
}
