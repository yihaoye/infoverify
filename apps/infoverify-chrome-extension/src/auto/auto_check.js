// ---------- Automatic checks, in the background script ----------
// Answers the reader of a page (reader.js): which of the paragraphs that were read is
// checked now.
import "../theme.js";
import { findCheck, listLiveChecks, runIdOf } from "../modules/history.js";
import { SHORTEST_VALID_MS, expiryOf, isCurrent } from "../modules/outcome.js";
import { MAX_PER_HOUR, MIN_GAP_MS, clockTime, gapEnd, inOrder, noteStarted, readState, readStatus } from "./limits.js";
import { addSite, findSite, getSites, patternOf, removeSite, requestAccess, siteOf } from "./sites.js";

// How long a paragraph must stay in view. Shorter would also check what is only passed by.
const SECONDS_IN_VIEW = 3;
// Automatic checks that wait or run. More would be done long after the text was read.
const MAX_UNFINISHED = 3;
const ASK_AGAIN_MS = 1000;
// While only texts wait whose translation is missing.
const UNTRANSLATED_AGAIN_MS = 3000;

// Never in an incognito window.
async function settingsFor({ tab }) {
  const isOn = tab && !tab.incognito && findSite(await getSites(), tab.url);
  return isOn ? { seconds: SECONDS_IN_VIEW } : { stop: true };
}

// Says on the icon that it is running, or why it is not: otherwise nobody could tell.
export async function startReader(sender) {
  const settings = await settingsFor(sender);
  const { tab } = sender;
  if (!settings.stop) await showOnIcon(tab.id, await readStatus());
  return settings;
}

// `start` begins a check: { runId, input, tabId }. `reuse` shows one that is there already
// in this page too: (runId, { url, tabId }). `isByline` says whether a text is only about
// another one, such as who posted it and when. `choose`: see choose.js.
export async function answerReader(sender, paragraphs, work) {
  const settings = await settingsFor(sender);
  if (settings.stop) {
    if (sender.tab) await showOnIcon(sender.tab.id, { name: "off" });
    return settings;
  }
  return inOrder(() => answer(sender.tab, paragraphs, settings, work));
}

async function answer(tab, paragraphs, settings, { start, reuse, choose, isByline }) {
  const { skip, best, untranslated } = await choose(paragraphs);
  const reply = { ...settings, skip, waitMs: ASK_AGAIN_MS };
  // Settings offers the download.
  if (untranslated) await chrome.storage.session.set({ translationPending: untranslated });
  const now = Date.now();
  const state = await readState();
  const status = await readStatus(state, now);
  const isUntranslated = best < 0 && Boolean(untranslated);
  await showOnIcon(tab.id, isUntranslated && status.name === "on" ? { name: "untranslated" } : status);
  if (best < 0) return { ...reply, waitMs: isUntranslated ? UNTRANSLATED_AGAIN_MS : ASK_AGAIN_MS };

  const { text } = paragraphs[best];
  const runId = await runIdOf(text);
  const known = await findCheck(runId);
  if (known?.isIgnored) return { ...reply, skip: [...skip, best] };
  if (known && isCurrent(known)) {
    await reuse(runId, { url: tab.url, tabId: tab.id });
    // What the user had checked is not checked again by itself.
    const validMs = known.isAuto && known.state === "done" ? expiryOf(known) - Date.now() : SHORTEST_VALID_MS;
    return { ...reply, check: { index: best, runId, validMs } };
  }
  // The user deleted it.
  if (!known && state.known.includes(runId)) return { ...reply, skip: [...skip, best] };

  const waitMs = Math.max(status.until, gapEnd(state)) - now;
  if (waitMs > 0) return { ...reply, waitMs };
  // The user's own checks go first (offscreen.js).
  const isBusy = (await listLiveChecks()).filter((check) => check.isAuto && check.state !== "done").length >= MAX_UNFINISHED;
  if (isBusy || status.name !== "on") return reply;

  // Last, because it takes the model. The next request brings the other paragraphs.
  if (await isByline(text)) return { ...reply, skip: [...skip, best] };

  await noteStarted(state, runId, now);
  await countOnIcon(tab.id);
  // Without the title of the page: with it, any paragraph of an article would turn green
  // because the headline is widely reported.
  await start({ runId, tabId: tab.id, pageTitle: tab.title || "", input: { selectionText: text, url: tab.url, title: "" } });
  return { ...reply, check: { index: best, runId, validMs: SHORTEST_VALID_MS }, waitMs: MIN_GAP_MS };
}

// ---------- The toolbar icon ----------
const ICON_STATES = {
  on: { text: "on", title: () => "automatic checks are on for this website. Nothing on this page was checked yet" },
  download: { text: "↓", title: () => "automatic checks start when the on-device model is downloaded. Settings show how far it is" },
  deleted: { text: "off", title: () => "automatic checks need the article comparison, which is not downloaded. Download it in Settings" },
  paused: { text: "!", title: (until) => `automatic checks pause until ${clockTime(until)}, because Google News did not answer every search` },
  limit: { text: "!", title: (until) => `automatic checks pause until ${clockTime(until)}, because ${MAX_PER_HOUR} were made in the last hour` },
  untranslated: { text: "!", title: () => "text in another language is only checked when Chrome's translation is downloaded. Download it in Settings" },
  off: { text: "", title: () => "your checks" }
};

async function writeOnIcon(tabId, text, title) {
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ tabId, color: globalThis.infoverifyTheme.badges.unclear }),
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setTitle({ tabId, title: `InfoVerify: ${title}` })
  ]).catch(() => {});
}

// Pages that were waiting for the model, or lose it.
export async function noteModelChange() {
  const sites = await getSites();
  if (sites.length === 0) return;
  const tabs = await chrome.tabs.query({ url: sites.map(patternOf) });
  await Promise.all(tabs.map((tab) => startReader({ tab })));
}

// "3" and "3!" are both three.
const countShown = async (tabId) => parseInt(await chrome.action.getBadgeText({ tabId }).catch(() => ""), 10) || 0;

// A number that is there already stays, with a "!" while nothing more is checked.
async function showOnIcon(tabId, { name, until }) {
  const { text, title } = ICON_STATES[name];
  const count = name === "off" ? 0 : await countShown(tabId);
  if (count === 0) await writeOnIcon(tabId, text, title(until));
  else if (name === "on") await writeOnIcon(tabId, String(count), countTitle(count));
  else await writeOnIcon(tabId, `${count}!`, `${countTitle(count)}. Now ${title(until)}`);
}

const countTitle = (count) => `${count} paragraph${count === 1 ? "" : "s"} of this page checked automatically`;

// How many paragraphs of this page were checked. Otherwise a page on which nothing was
// found would look as if nothing had happened. Chrome clears it with the next page.
async function countOnIcon(tabId) {
  const count = await countShown(tabId) + 1;
  await writeOnIcon(tabId, String(count), countTitle(count));
}

// From the menu of the toolbar icon. The list in Settings shows what came of it.
export async function toggleSite(url) {
  const site = siteOf(url);
  if (site) {
    // Chrome only asks right after the click, so before the settings are read. It does
    // not ask again for a website that has the access.
    const allowed = requestAccess(site);
    const known = findSite(await getSites(), url);
    if (known) await removeSite(known);
    else if (await allowed) await addSite(site);
  }
  await chrome.tabs.create({ url: "src/options/options.html#auto" });
}
