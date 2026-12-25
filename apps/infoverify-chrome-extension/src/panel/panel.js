// ---------- Panel entry point: wires UI events and Chrome messaging ----------
import { DEBUG_PREFIX } from "./modules/constants.js";
import { state } from "./modules/state.js";
import {
  rerunButtonEl,
  settingsButtonEl,
  downloadModelButtonEl,
  localAiNoticeEl,
  localAiNoticeTitleEl,
  localAiNoticeTextEl,
  localAiNoticeActionEl
} from "./modules/dom.js";
import { updateModePill, renderVerification } from "./modules/render.js";
import {
  requestRun,
  startVerification,
  hydrateInitialState,
  getPreferredAnalysisMode
} from "./modules/verification.js";
import { getModelAvailability, downloadModel } from "./modules/model.js";
import { getPreferredOutputLanguage } from "./modules/language.js";
import { localAiCopy } from "./modules/local_ai_copy.js";
import { reportError, setStatus } from "./modules/logging.js";

// ---------- UI events ----------
// Re-checks the current selection with the mode chosen in Settings.
rerunButtonEl.addEventListener("click", async () => {
  const started = await requestRun(await getPreferredAnalysisMode());
  if (!started) {
    setStatus("Select text on a page, then right-click “Fact Check the Info”.");
    return;
  }
  refreshModelStatus().catch(() => {});
});

settingsButtonEl.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

localAiNoticeActionEl.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

let modelDownloadRunning = false;
let modelDownloadFailed = false;

const NOTICE_BY_AVAILABILITY = {
  unavailable: "unsupported",
  downloadable: "needsDownload",
  downloading: "downloading"
};

// Shows the local AI's state on the download button and the notice card. Both
// are hidden when the model is ready or Cloud AI is selected.
async function refreshModelStatus() {
  const [mode, outputLanguage, availability] = await Promise.all([
    getPreferredAnalysisMode(),
    getPreferredOutputLanguage(),
    getModelAvailability()
  ]);
  const copy = localAiCopy(outputLanguage);
  let noticeId = mode === "cloud" ? undefined : NOTICE_BY_AVAILABILITY[availability];
  if (noticeId && modelDownloadRunning) noticeId = "downloading";
  else if (noticeId === "needsDownload" && modelDownloadFailed) noticeId = "failed";

  const notice = copy.notice[noticeId];
  localAiNoticeEl.hidden = !notice;
  localAiNoticeTitleEl.textContent = notice?.title || "";
  localAiNoticeTextEl.textContent = notice?.text || "";
  localAiNoticeActionEl.hidden = noticeId !== "unsupported";
  localAiNoticeActionEl.textContent = copy.openSettings;

  downloadModelButtonEl.hidden = !notice || noticeId === "unsupported";
  // The running download updates its own percentage on the button.
  if (modelDownloadRunning) return;
  downloadModelButtonEl.disabled = false;
  downloadModelButtonEl.textContent = {
    downloading: "Resume model download",
    failed: "Download failed — retry"
  }[noticeId] || "Download local AI";
}

downloadModelButtonEl.addEventListener("click", async () => {
  modelDownloadRunning = true;
  modelDownloadFailed = false;
  downloadModelButtonEl.disabled = true;
  downloadModelButtonEl.textContent = "Downloading…";
  refreshModelStatus().catch(() => {});
  try {
    await downloadModel({
      onProgress: (percent) => {
        downloadModelButtonEl.textContent = `Downloading… ${percent}%`;
      }
    });
    const copy = localAiCopy(await getPreferredOutputLanguage());
    setStatus(state.currentVerification?.input ? copy.readyRecheck : copy.ready);
  } catch (err) {
    reportError("downloadModel", err);
    modelDownloadFailed = true;
  }
  modelDownloadRunning = false;
  await refreshModelStatus();
});

// Settings apply to the next run; point at ⟳ when a result is already shown.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !(changes.outputLanguage || changes.analysisMode)) return;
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

// ---------- Background -> panel messaging ----------
chrome.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "VERIFY_STARTED") {
    const payload = message.payload || {};
    state.currentVerification = payload;
    updateModePill(payload.mode);
    if (payload.state === "loading" && payload.input) {
      void startVerification(payload);
    }
  }

  if (message.type === "VERIFY_RESULT") {
    const payload = message.payload || {};
    state.currentVerification = {
      ...state.currentVerification,
      state: "done",
      result: payload
    };
    renderVerification(payload);
  }
});

hydrateInitialState().catch(() => {});
refreshModelStatus().catch(() => {});
