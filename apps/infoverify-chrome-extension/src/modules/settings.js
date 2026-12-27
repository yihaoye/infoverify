// ---------- Settings from chrome.storage ----------
// Used by the background script and the Settings page. The offscreen document has no
// chrome.storage or chrome.permissions, so a check receives them from here.
import { GOOGLE_NEWS_ORIGIN } from "./constants.js";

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
  if (await isFilterDeleted()) return [];
  return ["relevance", ...(await stanceLabelsEnabled() ? ["stance"] : [])];
}

// Everything a check needs to know.
export async function getCheckSettings() {
  const [stanceLabels, googleNewsAllowed] = await Promise.all([
    stanceLabelsEnabled(),
    chrome.permissions.contains({ origins: [GOOGLE_NEWS_ORIGIN] })
  ]);
  return { stanceLabels, googleNewsAllowed };
}
