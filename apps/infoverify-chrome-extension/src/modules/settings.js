// ---------- Settings from chrome.storage ----------
// Used by the background script and the Settings page. The offscreen document has no
// chrome.storage or chrome.permissions, so a check receives them from here.
import { GEMINI_DEFAULT_MODEL, GEMINI_ORIGIN, GOOGLE_NEWS_ORIGIN } from "./constants.js";
import { getPreferredOutputLanguage } from "./language.js";

// The analysis mode chosen on the Options page ("local" by default).
export async function getPreferredAnalysisMode() {
  const { analysisMode } = await chrome.storage.sync.get({ analysisMode: "local" });
  return analysisMode === "cloud" ? "cloud" : "local";
}

// Support / contradict labels are off by default (Settings).
export async function stanceLabelsEnabled() {
  const { stanceLabels } = await chrome.storage.sync.get({ stanceLabels: false });
  return stanceLabels === true;
}

// Finished checks are kept on this device unless turned off (Settings).
export async function historyEnabled() {
  const { keepHistory } = await chrome.storage.local.get({ keepHistory: true });
  return keepHistory !== false;
}

// The user deleted the model that filters the articles, on this device. It is not
// downloaded again until they ask for it.
export async function isFilterDeleted() {
  const { filterDeleted } = await chrome.storage.local.get({ filterDeleted: false });
  return filterDeleted === true;
}

// The local models the current settings need, the most useful one first. The labels are
// only given to filtered articles.
export async function neededModels() {
  if (await getPreferredAnalysisMode() === "cloud" || await isFilterDeleted()) return [];
  return ["relevance", ...(await stanceLabelsEnabled() ? ["stance"] : [])];
}

const isAllowed = (origin) => chrome.permissions.contains({ origins: [origin] });

// Everything a check needs to know. The API key and model are stored in
// chrome.storage.local (never sync) so the secret stays on this device. See the
// Options page and PRIVACY.md.
export async function getCheckSettings(mode) {
  const [outputLanguage, stanceLabels, googleNewsAllowed] = await Promise.all([
    getPreferredOutputLanguage(),
    stanceLabelsEnabled(),
    isAllowed(GOOGLE_NEWS_ORIGIN)
  ]);
  const settings = { outputLanguage, stanceLabels, googleNewsAllowed };
  if (mode !== "cloud") return settings;

  const { cloudApiKey, cloudModel } = await chrome.storage.local.get({ cloudApiKey: "", cloudModel: "" });
  return {
    ...settings,
    cloud: {
      apiKey: String(cloudApiKey || "").trim(),
      model: String(cloudModel || "").trim() || GEMINI_DEFAULT_MODEL,
      allowed: await isAllowed(GEMINI_ORIGIN)
    }
  };
}
