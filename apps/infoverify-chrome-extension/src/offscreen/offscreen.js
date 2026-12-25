// ---------- Runs checks in the background, whether or not the side panel is open ----------
// Only chrome.runtime is available here: settings arrive with the check, and
// updates go to the background script, which stores and shows them.
import { googleNewsCacheTtlMs } from "../panel/modules/constants.js";
import { reportError } from "../panel/modules/logging.js";
import { formatError } from "../panel/modules/utils.js";
import { normalizeResult, errorResult } from "../panel/modules/normalize.js";
import { runLocalAnalysis } from "../panel/modules/analysis.js";
import { runCloudAnalysis } from "../panel/modules/cloud.js";

let controller = null;
let idleTimer = 0;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "RUN_CHECK") return;
  sendResponse(true);
  void run(message);
});

// A new check replaces the running one.
async function run({ runId, mode, input, settings }) {
  controller?.abort();
  window.clearTimeout(idleTimer);
  const { signal } = controller = new AbortController();
  const onUpdate = (change) => {
    if (!signal.aborted) chrome.runtime.sendMessage({ type: "CHECK_UPDATE", runId, change }).catch(() => {});
  };
  const startedAt = performance.now();
  let result;
  try {
    const payload = mode === "cloud"
      ? await runCloudAnalysis(input, settings, signal)
      : await runLocalAnalysis(input, settings, signal, onUpdate);
    result = normalizeResult(payload, mode, input);
  } catch (err) {
    if (signal.aborted) return;
    reportError("check failed", err, { input, mode });
    result = errorResult({ input, mode, message: formatError(err), needsSettings: err?.needsSettings });
  }
  if (signal.aborted) return;
  onUpdate({ state: "done", result: { ...result, elapsed_ms: performance.now() - startedAt } });
  // Frees the memory once the cached searches have expired too.
  idleTimer = window.setTimeout(() => window.close(), googleNewsCacheTtlMs);
}
