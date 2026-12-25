// ---------- Panel entry point: wires UI events and storage changes ----------
import { DEBUG_PREFIX } from "./modules/constants.js";
import { state } from "./modules/state.js";
import {
  rerunButtonEl,
  settingsButtonEl,
  downloadModelButtonEl,
  localAiNoticeEl,
  localAiNoticeTitleEl,
  localAiNoticeTextEl
} from "./modules/dom.js";
import { updateModePill, setStatus } from "./modules/render.js";
import { requestRun, showVerification, hydrateInitialState } from "./modules/verification.js";
import { getPreferredAnalysisMode, stanceLabelsEnabled } from "./modules/settings.js";
import { isModelReady, downloadModels, modelSizeMB } from "./modules/local_models.js";
import { getPreferredOutputLanguage, downloadTranslationFor } from "./modules/language.js";
import { localCopy } from "./modules/local_copy.js";
import { reportError } from "./modules/logging.js";

// ---------- UI events ----------
// Re-checks the current selection with the mode chosen in Settings.
rerunButtonEl.addEventListener("click", async () => {
  const input = state.currentVerification?.input;
  if (input && await getPreferredAnalysisMode() === "local") {
    setStatus("Preparing…");
    await downloadTranslationFor(input);
  }
  const started = await requestRun();
  if (!started) {
    setStatus("Select text on a page, then right-click “Fact Check the Info”.");
    return;
  }
  refreshModelStatus().catch(() => {});
});

settingsButtonEl.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

let modelDownloadRunning = false;
let modelDownloadFailed = false;

// Models the current settings need and that are not on this device yet.
async function missingModels() {
  if (await getPreferredAnalysisMode() === "cloud") return [];
  const needed = await stanceLabelsEnabled() ? ["relevance", "stance"] : ["relevance"];
  const ready = await Promise.all(needed.map(isModelReady));
  return needed.filter((_, index) => !ready[index]);
}

// Shows the download button and the notice card while a model is missing.
async function refreshModelStatus() {
  const [missing, outputLanguage] = await Promise.all([missingModels(), getPreferredOutputLanguage()]);
  const visible = missing.length > 0;
  localAiNoticeEl.hidden = !visible;
  downloadModelButtonEl.hidden = !visible;
  if (!visible) return;

  const noticeId = modelDownloadRunning ? "downloading"
    : modelDownloadFailed ? "failed"
      : missing.includes("relevance") ? "needsDownload" : "needsLabels";
  const notice = localCopy(outputLanguage).notice[noticeId];
  const size = modelSizeMB(missing);
  localAiNoticeTitleEl.textContent = notice.title;
  localAiNoticeTextEl.textContent = notice.text(size);
  // The running download updates its own percentage on the button.
  if (modelDownloadRunning) return;
  downloadModelButtonEl.disabled = false;
  downloadModelButtonEl.textContent = modelDownloadFailed ? "Download failed, retry" : `Download model (${size} MB)`;
}

downloadModelButtonEl.addEventListener("click", async () => {
  modelDownloadRunning = true;
  modelDownloadFailed = false;
  downloadModelButtonEl.disabled = true;
  downloadModelButtonEl.textContent = "Downloading…";
  refreshModelStatus().catch(() => {});
  // Uses the same click; a failure only means the original wording is searched.
  if (state.currentVerification?.input) downloadTranslationFor(state.currentVerification.input).catch(() => {});
  try {
    await downloadModels(await missingModels(), {
      onProgress: (percent) => {
        downloadModelButtonEl.textContent = `Downloading… ${percent}%`;
      }
    });
    const copy = localCopy(await getPreferredOutputLanguage());
    setStatus(state.currentVerification?.input ? copy.readyRecheck : copy.ready);
  } catch (err) {
    reportError("downloadModels", err);
    modelDownloadFailed = true;
  }
  modelDownloadRunning = false;
  await refreshModelStatus();
});

// Settings apply to the next run; point at ⟳ when a result is already shown.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "session" && changes.currentVerification?.newValue) {
    showVerification(changes.currentVerification.newValue);
    return;
  }
  if (areaName !== "sync" || !(changes.outputLanguage || changes.analysisMode || changes.stanceLabels)) return;
  refreshModelStatus().catch(() => {});
  if (state.currentVerification?.input) {
    setStatus("Settings changed. Click ⟳ to re-check with the new settings.");
  } else if (changes.analysisMode) {
    updateModePill(changes.analysisMode.newValue);
  }
});

window.addEventListener("error", (event) => {
  console.error(`${DEBUG_PREFIX} window error`, {
    message: event.message,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
    stack: event.error?.stack || "",
    error: event.error || null
  });
});

window.addEventListener("unhandledrejection", (event) => {
  console.error(`${DEBUG_PREFIX} unhandled rejection`, {
    reason: event.reason,
    stack: event.reason?.stack || ""
  });
});

hydrateInitialState().catch(() => {});
refreshModelStatus().catch(() => {});
