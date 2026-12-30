// ---------- Automatic checks, in the background script ----------
// Answers the reader of a page (reader.js): which of the paragraphs that were read is
// checked now. Google News may block someone who searches a lot, so there are limits.
import "../theme.js";
import { findCheck, listLiveChecks, runIdOf } from "../modules/history.js";
import { isModelReady } from "../modules/local_models.js";
import { SHORTEST_VALID_MS, expiryOf, isCurrent } from "../modules/outcome.js";
import { isFilterDeleted } from "../modules/settings.js";
import { addSite, findSite, getSites, patternOf, removeSite, requestAccess, siteOf } from "./sites.js";
import { choose } from "./choose.js";

// How long a paragraph must stay in view. Shorter would also check what is only passed by.
const SECONDS_IN_VIEW = 3;
// One check needs up to ten searches, or sixteen in two languages. 158 checks in 21 minutes were not blocked, see
// tools/auto-check/README.md.
const MIN_GAP_MS = 5000;
const MAX_PER_HOUR = 100;
// Automatic checks that wait or run. More would be done long after the text was read.
const MAX_UNFINISHED = 3;
const HOUR_MS = 60 * 60 * 1000;
// After Google News did not answer, or not every search.
const PAUSE_MS = 15 * 60 * 1000;
// Run ids of the texts that were checked since the browser started, so that one that the
// user deleted is not checked again.
const MAX_KNOWN = 300;
const ASK_AGAIN_MS = 1000;

const STATE_KEY = "autoState";

// { started: times of the last hour, pausedUntil, known: run ids }
async function readState() {
  const { [STATE_KEY]: state } = await chrome.storage.session.get({ [STATE_KEY]: { started: [], pausedUntil: 0, known: [] } });
  return state;
}

const writeState = (state) => chrome.storage.session.set({ [STATE_KEY]: state });

// Several pages can ask at once.
let queue = Promise.resolve();
function inOrder(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

// Never in an incognito window.
async function settingsFor({ tab }) {
  const isOn = tab && !tab.incognito && findSite(await getSites(), tab.url);
  return isOn ? { seconds: SECONDS_IN_VIEW } : { stop: true };
}

const missingState = async () => (await isFilterDeleted() ? "deleted" : "download");

// Says on the icon that it is running, or why it is not: otherwise nobody could tell.
export async function startReader(sender) {
  const settings = await settingsFor(sender);
  const { tab } = sender;
  if (!settings.stop) await showOnIcon(tab.id, await isModelReady("news") ? "on" : await missingState());
  return settings;
}

function waitFor({ started, pausedUntil }, now) {
  const recent = started.filter((time) => now - time < HOUR_MS);
  return Math.max(
    pausedUntil - now,
    recent.length > 0 ? recent.at(-1) + MIN_GAP_MS - now : 0,
    recent.length >= MAX_PER_HOUR ? recent[recent.length - MAX_PER_HOUR] + HOUR_MS - now : 0,
    0
  );
}

// `start` begins a check: { runId, input, tabId }. `reuse` shows one that is there already
// in this page too: (runId, { url, tabId }). `isByline` says whether a text is only about
// another one, such as who posted it and when.
export async function answerReader(sender, paragraphs, start, reuse, isByline) {
  const settings = await settingsFor(sender);
  if (settings.stop) {
    if (sender.tab) await showOnIcon(sender.tab.id, "off");
    return settings;
  }
  return inOrder(() => answer(sender.tab, paragraphs, settings, start, reuse, isByline));
}

async function answer(tab, paragraphs, settings, start, reuse, isByline) {
  const { skip, best } = choose(paragraphs);
  const reply = { ...settings, skip, waitMs: ASK_AGAIN_MS };
  if (best < 0) return reply;

  const { text } = paragraphs[best];
  const state = await readState();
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

  const now = Date.now();
  const waitMs = waitFor(state, now);
  if (waitMs > 0) {
    await showOnIcon(tab.id, state.pausedUntil > now ? "paused" : waitMs > MIN_GAP_MS ? "limit" : "on");
    return { ...reply, waitMs };
  }
  // The user's own checks go first (offscreen.js). Without the models every result would be grey.
  const isBusy = (await listLiveChecks()).filter((check) => check.isAuto && check.state !== "done").length >= MAX_UNFINISHED;
  const isReady = await isModelReady("news");
  if (!isReady) await showOnIcon(tab.id, await missingState());
  if (isBusy || !isReady) return { ...reply, waitMs: ASK_AGAIN_MS };

  // Last, because it takes the model. The next request brings the other paragraphs.
  if (await isByline(text)) return { ...reply, skip: [...skip, best] };

  state.started = [...state.started.filter((time) => now - time < HOUR_MS), now];
  state.known = [...state.known.filter((id) => id !== runId), runId].slice(-MAX_KNOWN);
  await writeState(state);
  await countOnIcon(tab.id);
  // Without the title of the page: with it, any paragraph of an article would turn green
  // because the headline is widely reported.
  await start({ runId, tabId: tab.id, pageTitle: tab.title || "", input: { selectionText: text, url: tab.url, title: "" } });
  return { ...reply, check: { index: best, runId, validMs: SHORTEST_VALID_MS }, waitMs: MIN_GAP_MS };
}

// ---------- The toolbar icon ----------
const ICON_STATES = {
  on: { text: "on", title: "automatic checks are on for this website. Nothing on this page was checked yet" },
  download: { text: "↓", title: "automatic checks start when the on-device model is downloaded. Settings show how far it is" },
  deleted: { text: "off", title: "automatic checks need the article comparison, which is not downloaded. Download it in Settings" },
  paused: { text: "!", title: "automatic checks pause for up to 15 minutes, because Google News did not answer" },
  limit: { text: "!", title: `automatic checks pause, because ${MAX_PER_HOUR} were made in the last hour` },
  off: { text: "", title: "your checks" }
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

const countShown = async (tabId) => Number(await chrome.action.getBadgeText({ tabId }).catch(() => "")) || 0;

// A number that is there already stays.
async function showOnIcon(tabId, name) {
  const { text, title } = ICON_STATES[name];
  const count = name === "off" ? 0 : await countShown(tabId);
  if (count === 0) await writeOnIcon(tabId, text, title);
  else if (name !== "on") await writeOnIcon(tabId, String(count), title);
}

// How many paragraphs of this page were checked. Otherwise a page on which nothing was
// found would look as if nothing had happened. Chrome clears it with the next page.
async function countOnIcon(tabId) {
  const count = await countShown(tabId) + 1;
  await writeOnIcon(tabId, String(count), `${count} paragraph${count === 1 ? "" : "s"} of this page checked automatically`);
}

export async function noteFinished({ coverage }) {
  if (coverage?.reason !== "newsFailed" && !coverage?.incomplete) return;
  await inOrder(async () => writeState({ ...await readState(), pausedUntil: Date.now() + PAUSE_MS }));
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
