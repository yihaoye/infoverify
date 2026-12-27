// ---------- Settings page ----------
import { GEMINI_DEFAULT_MODEL, GEMINI_ORIGIN } from "../modules/constants.js";
import { getPreferredOutputLanguage } from "../modules/language.js";
import { getPreferredAnalysisMode, historyEnabled, isFilterDeleted } from "../modules/settings.js";
import { showAutoSettings } from "../auto/auto_settings.js";
import { getAutoSettings } from "../auto/sites.js";
import { showModels } from "./models.js";
import { showTranslations } from "./translations.js";
import { OPTIONS_COPY } from "./options_copy.js";

const byId = (id) => document.getElementById(id);
const [languageEl, historyEl, modeEl, keyEl, cloudModelEl, savedEl, advancedEl] =
  ["outputLanguage", "keepHistory", "analysisMode", "cloudApiKey", "cloudModel", "saved", "advanced"].map(byId);

const language = await getPreferredOutputLanguage();
const copy = OPTIONS_COPY[language];

let savedTimer = 0;
function showSaved() {
  savedEl.textContent = copy.saved;
  savedEl.classList.add("shown");
  window.clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => {
    savedEl.classList.remove("shown");
    savedEl.textContent = "";
  }, 1500);
}

function showMode(mode, note = "") {
  modeEl.value = mode;
  byId("cloud").hidden = mode !== "cloud";
  byId("modeHelp").textContent = note || (mode === "cloud" ? copy.modeCloudHelp : copy.modeLocalHelp);
}

// Automatic checks need the filter and Local AI.
async function showAutoPaused() {
  const { sites } = await getAutoSettings();
  const reason = sites.length === 0 ? "" : await getPreferredAnalysisMode() === "cloud" ? copy.autoPaused.cloud : await isFilterDeleted() ? copy.autoPaused.filter : "";
  byId("autoPaused").textContent = reason;
  byId("autoPaused").hidden = !reason;
}

// Cloud mode needs host permission for the Gemini API. The select's change
// event carries the user gesture that chrome.permissions.request requires; if
// the user declines, fall back to local mode.
async function saveMode() {
  const wantsCloud = modeEl.value === "cloud";
  const granted = !wantsCloud || await chrome.permissions.request({ origins: [GEMINI_ORIGIN] }).catch(() => false);
  const mode = wantsCloud && granted ? "cloud" : "local";
  await chrome.storage.sync.set({ analysisMode: mode });
  showMode(mode, granted ? "" : copy.modeDeclined);
  if (granted) showSaved();
}

async function saveCloud() {
  await chrome.storage.local.set({ cloudApiKey: keyEl.value.trim(), cloudModel: cloudModelEl.value.trim() });
  showSaved();
}

document.documentElement.lang = language;
document.title = `${copy.heading} · InfoVerify`;
for (const node of document.querySelectorAll("[data-text]")) node.textContent = copy[node.dataset.text];

// ---------- What is stored ----------
const { outputLanguage } = await chrome.storage.sync.get({ outputLanguage: "auto" });
languageEl.value = outputLanguage;
historyEl.checked = await historyEnabled();
const mode = await getPreferredAnalysisMode();
showMode(mode);
advancedEl.open = mode === "cloud";
// The API key is a secret: it is kept in local storage only (never synced).
const cloud = await chrome.storage.local.get({ cloudApiKey: "", cloudModel: "" });
keyEl.value = cloud.cloudApiKey;
cloudModelEl.value = cloud.cloudModel;
cloudModelEl.placeholder = GEMINI_DEFAULT_MODEL;

languageEl.addEventListener("change", async () => {
  await chrome.storage.sync.set({ outputLanguage: languageEl.value });
  // This page is in that language too.
  location.reload();
});
historyEl.addEventListener("change", async () => {
  await chrome.storage.local.set({ keepHistory: historyEl.checked });
  showSaved();
});
modeEl.addEventListener("change", () => void saveMode());
keyEl.addEventListener("change", () => void saveCloud());
cloudModelEl.addEventListener("change", () => void saveCloud());
chrome.storage.onChanged.addListener((changes) => {
  if (changes.analysisMode || changes.filterDeleted || changes.autoSites) void showAutoPaused();
});

await Promise.all([
  showModels({ container: byId("models"), totalEl: byId("modelTotal"), copy: copy.model, language }),
  showTranslations({ section: byId("translation"), container: byId("translations"), copy: copy.languagePack, language }),
  showAutoPaused(),
  showAutoSettings(byId("autoSettings"), language).then((heading) => {
    byId("autoHeading").textContent = heading;
  })
]);
// It was empty when Chrome looked for the place to scroll to.
if (location.hash === "#auto") byId("auto").scrollIntoView();
// Tries again what failed. Does nothing when no model is missing.
chrome.runtime.sendMessage({ type: "DOWNLOAD_MISSING_MODELS" }).catch(() => {});
