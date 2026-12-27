import { deleteModel, isModelReady } from "../modules/local_models.js";
import { downloadTranslation, getPreferredOutputLanguage, translationAvailability } from "../modules/language.js";
import { historyEnabled, neededModels } from "../modules/settings.js";
import { showAutoSettings } from "../auto/auto_settings.js";

const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com/*";
const analysisModeEl = document.getElementById("analysisMode");
const outputLanguageEl = document.getElementById("outputLanguage");
const cloudApiKeyEl = document.getElementById("cloudApiKey");
const cloudModelEl = document.getElementById("cloudModel");
const saveStatusEl = document.getElementById("saveStatus");
const cloudFieldsEl = document.getElementById("cloudFields");
const localFieldsEl = document.getElementById("localFields");
const stanceLabelsEl = document.getElementById("stanceLabels");
const keepHistoryEl = document.getElementById("keepHistory");

// Settings of the mode that is not selected cannot be edited.
function syncModeFields() {
  localFieldsEl.disabled = analysisModeEl.value === "cloud";
  cloudFieldsEl.disabled = analysisModeEl.value !== "cloud";
}

async function loadSettings() {
  // Mode and output language are non-secret preferences: keep them in sync storage.
  const { analysisMode = "local", outputLanguage = "auto", stanceLabels = false } = await chrome.storage.sync.get({
    analysisMode: "local",
    outputLanguage: "auto",
    stanceLabels: false
  });
  stanceLabelsEl.checked = stanceLabels === true;
  keepHistoryEl.checked = await historyEnabled();
  analysisModeEl.value = analysisMode === "cloud" ? "cloud" : "local";
  syncModeFields();
  outputLanguageEl.value = String(outputLanguage || "auto");

  // The API key is a secret: keep it in local storage only (never synced).
  const { cloudApiKey = "", cloudModel = "" } = await chrome.storage.local.get({
    cloudApiKey: "",
    cloudModel: ""
  });
  cloudApiKeyEl.value = String(cloudApiKey || "");
  cloudModelEl.value = String(cloudModel || "");
}

function flashSaved() {
  saveStatusEl.textContent = "Saved";
  window.setTimeout(() => {
    if (saveStatusEl.textContent === "Saved") {
      saveStatusEl.textContent = "";
    }
  }, 1500);
}

// Cloud mode needs host permission for the Gemini API. The select's change
// event carries the user gesture that chrome.permissions.request requires; if
// the user declines, fall back to local mode.
async function saveAnalysisMode() {
  const wantsCloud = analysisModeEl.value === "cloud";
  // Enable the key field right away rather than after the permission prompt.
  syncModeFields();
  const granted = wantsCloud
    ? await chrome.permissions.request({ origins: [GEMINI_ORIGIN] }).catch(() => false)
    : true;
  const analysisMode = wantsCloud && granted ? "cloud" : "local";
  analysisModeEl.value = analysisMode;
  syncModeFields();
  await chrome.storage.sync.set({ analysisMode });

  if (!granted) {
    saveStatusEl.textContent = "Cloud AI needs permission to connect to the Gemini API; staying on Local AI.";
  } else if (analysisMode === "cloud" && !cloudApiKeyEl.value.trim()) {
    saveStatusEl.textContent = "Saved. Add your Gemini API key below to use Cloud AI.";
  } else {
    flashSaved();
  }
}

async function saveLanguage() {
  await chrome.storage.sync.set({
    outputLanguage: outputLanguageEl.value || "auto"
  });
  flashSaved();
}

// The background script notices the change and downloads the model.
async function saveStanceLabels() {
  const stanceLabels = stanceLabelsEl.checked;
  await chrome.storage.sync.set({ stanceLabels });
  if (!stanceLabels) await deleteModel("stance");
  flashSaved();
}

async function saveKeepHistory() {
  await chrome.storage.local.set({ keepHistory: keepHistoryEl.checked });
  flashSaved();
}

async function saveCloud() {
  await chrome.storage.local.set({
    cloudApiKey: cloudApiKeyEl.value.trim(),
    cloudModel: cloudModelEl.value.trim()
  });
  flashSaved();
}

// ---------- On-device model ----------
const modelStatusEl = document.getElementById("modelStatus");
const modelProgressEl = document.getElementById("modelProgress");
const modelRetryEl = document.getElementById("modelRetry");

async function refreshModelStatus() {
  const names = await neededModels();
  const ready = (await Promise.all(names.map(isModelReady))).every(Boolean);
  const { modelDownload } = await chrome.storage.session.get({ modelDownload: null });
  const running = !ready && modelDownload?.state === "running";
  const failed = !ready && modelDownload?.state === "failed";
  modelStatusEl.textContent = names.length === 0 ? "Not used in Cloud AI mode"
    : ready ? "Ready"
      : running ? `Downloading… ${modelDownload.percent}%`
        : failed ? "The download did not finish. Check the connection and free disk space."
          : "Waiting to download…";
  modelProgressEl.hidden = !running;
  if (running) modelProgressEl.value = modelDownload.percent;
  modelRetryEl.hidden = !failed;
}

// Does nothing when no model is missing.
function downloadMissingModels() {
  chrome.runtime.sendMessage({ type: "DOWNLOAD_MISSING_MODELS" }).catch(() => {});
}

modelRetryEl.addEventListener("click", downloadMissingModels);

// ---------- Translation ----------
const translationsEl = document.getElementById("translations");
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

// Chrome's translator knows "zh" and "zh-Hant"; other regional variants are dropped.
function translatorLanguage(tag) {
  const { language, script } = new Intl.Locale(tag).maximize();
  return language === "zh" && script === "Hant" ? "zh-Hant" : language;
}

// Languages the user reads, and the one the last check could not translate.
async function translationLanguages() {
  const { translationPending } = await chrome.storage.session.get({ translationPending: "" });
  const tags = [translationPending, await getPreferredOutputLanguage(), ...navigator.languages];
  return [...new Set(tags.filter(Boolean).map(translatorLanguage))].filter((language) => language !== "en");
}

async function translationRow(language) {
  const row = document.createElement("div");
  row.className = "row";
  const name = document.createElement("span");
  const status = document.createElement("span");
  name.textContent = languageNames.of(language);
  row.append(name, status);

  const availability = await translationAvailability(language);
  if (availability === "available") status.textContent = "Ready";
  else if (availability === "unavailable") status.textContent = "Not available in this browser";
  else {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Download";
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Downloading…";
      try {
        await downloadTranslation(language, (percent) => {
          button.textContent = `Downloading… ${percent}%`;
        });
        status.replaceChildren("Ready");
      } catch {
        button.disabled = false;
        button.textContent = "Download failed, try again";
      }
    });
    status.append(button);
  }
  return row;
}

async function refreshTranslations() {
  const languages = await translationLanguages();
  document.getElementById("translationField").hidden = languages.length === 0;
  translationsEl.replaceChildren(...await Promise.all(languages.map(translationRow)));
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (changes.modelDownload || (areaName === "sync" && (changes.analysisMode || changes.stanceLabels))) void refreshModelStatus();
  if (changes.outputLanguage || changes.translationPending) void refreshTranslations();
});

analysisModeEl.addEventListener("change", () => {
  void saveAnalysisMode();
});
outputLanguageEl.addEventListener("change", () => {
  void saveLanguage();
});
stanceLabelsEl.addEventListener("change", () => {
  void saveStanceLabels();
});
keepHistoryEl.addEventListener("change", () => {
  void saveKeepHistory();
});
cloudApiKeyEl.addEventListener("change", () => {
  void saveCloud();
});
cloudModelEl.addEventListener("change", () => {
  void saveCloud();
});

// Local mode is the default, so start disabled until settings load.
syncModeFields();
loadSettings().catch(() => {
  saveStatusEl.textContent = "Failed to load settings";
});
void refreshModelStatus();
void refreshTranslations();
// This page is in English only.
void showAutoSettings(document.getElementById("autoSettings"), "en").then((heading) => {
  document.getElementById("autoHeading").textContent = heading;
  // It was empty when Chrome looked for the place to scroll to.
  if (location.hash === "#auto") document.getElementById("auto").scrollIntoView();
});
downloadMissingModels();
