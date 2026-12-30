// ---------- Settings from chrome.storage ----------
// Used by the background script and the Settings page. The offscreen document has no
// chrome.storage or chrome.permissions, so a check receives them from here.
import { GOOGLE_NEWS_ORIGIN } from "./constants.js";
import { getPreferredOutputLanguage, guessLanguage } from "./language.js";

// Finished checks are kept on this device unless turned off (Settings).
export async function historyEnabled() {
  const { keepHistory } = await chrome.storage.local.get({ keepHistory: true });
  return keepHistory !== false;
}

// After how many days a check is deleted; 0 is never. The choices on the Settings page.
export const HISTORY_DAYS = [7, 30, 90, 0];

export async function historyDays() {
  const { historyDays: days } = await chrome.storage.local.get({ historyDays: 30 });
  return days;
}

// The user deleted the models that compare articles with a text, on this device. They are
// not downloaded again until the user asks for them.
export async function isFilterDeleted() {
  const { filterDeleted } = await chrome.storage.local.get({ filterDeleted: false });
  return filterDeleted === true;
}

// The local models to download without being asked.
export async function neededModels() {
  return await isFilterDeleted() ? [] : ["news"];
}

// Searching Google News instead of the headlines on this device. Access to it is not enough:
// the button next to selected text brings access to all websites.
const GOOGLE_NEWS_ACCESS = { origins: [GOOGLE_NEWS_ORIGIN] };

export async function isGoogleNewsOn() {
  const { googleNews } = await chrome.storage.local.get({ googleNews: false });
  return googleNews && await chrome.permissions.contains(GOOGLE_NEWS_ACCESS);
}

// Call it directly from a click: Chrome shows its prompt only then.
export async function setGoogleNews(wanted) {
  if (!wanted || await chrome.permissions.request(GOOGLE_NEWS_ACCESS).catch(() => false)) await chrome.storage.local.set({ googleNews: wanted });
}

// Everything a check needs to know. Automatic ones do not ask Wikipedia: they are about
// news, and what somebody reads should not go to one more website without their asking.
export async function getCheckSettings(input, isAuto) {
  return { languageGuess: await guessLanguage(input), useGoogleNews: await isGoogleNewsOn(), useWikipedia: !isAuto, outputLanguage: await getPreferredOutputLanguage() };
}

// What earlier versions let the user choose.
export async function removeOldSettings() {
  await Promise.all([chrome.storage.sync.remove("stanceLabels"), chrome.storage.local.remove("autoSeconds")]);
}
