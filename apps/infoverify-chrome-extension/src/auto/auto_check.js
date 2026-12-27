// ---------- Automatic checks, in the background script ----------
// Answers the reader of a page (reader.js): which of the paragraphs that were read is
// checked now. Google News may block someone who searches a lot, so there are limits.
import { findCheck, listChecks, listLiveChecks } from "../modules/history.js";
import { isModelReady } from "../modules/local_models.js";
import { isCurrent } from "../modules/outcome.js";
import { getPreferredAnalysisMode } from "../modules/settings.js";
import { addSite, findSite, getAutoSettings, patternOf, removeSite, requestAccess, siteOf } from "./sites.js";
import { choose } from "./choose.js";

// One check needs up to ten searches.
const MIN_GAP_MS = 15_000;
const MAX_PER_HOUR = 40;
const HOUR_MS = 60 * 60 * 1000;
// After Google News did not answer.
const PAUSE_MS = 15 * 60 * 1000;
// Texts that were checked since the browser started, so that a second visit costs nothing.
const MAX_KNOWN = 300;
const ASK_AGAIN_MS = 1000;

const STATE_KEY = "autoState";

// { started: times of the last hour, pausedUntil, known: { key of the text: run id } }
async function readState() {
  const { [STATE_KEY]: state } = await chrome.storage.session.get({ [STATE_KEY]: { started: [], pausedUntil: 0, known: {} } });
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

async function keyOf(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash).subarray(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Never in an incognito window. Not with Cloud AI either: it costs the user's own quota.
async function settingsFor({ tab }) {
  const { sites, seconds } = await getAutoSettings();
  const isOn = tab && !tab.incognito && findSite(sites, tab.url) && await getPreferredAnalysisMode() === "local";
  return isOn ? { seconds } : { stop: true };
}

// Says on the icon that it is running, or why it is not: otherwise nobody could tell.
export async function startReader(sender) {
  const settings = await settingsFor(sender);
  const { tab } = sender;
  if (!settings.stop) await showOnIcon(tab.id, await isModelReady("relevance") ? "on" : "download");
  else if (tab && await getPreferredAnalysisMode() === "cloud") await showOnIcon(tab.id, "cloud");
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

// `start` begins a check: { runId, input, tabId }.
export async function answerReader(sender, paragraphs, start) {
  const settings = await settingsFor(sender);
  if (settings.stop) {
    if (sender.tab) await showOnIcon(sender.tab.id, "off");
    return settings;
  }
  return inOrder(() => answer(sender.tab, paragraphs, settings, start));
}

async function answer(tab, paragraphs, settings, start) {
  const { skip, best } = choose(paragraphs);
  const reply = { ...settings, skip, waitMs: ASK_AGAIN_MS };
  if (best < 0) return reply;

  const { text } = paragraphs[best];
  const state = await readState();
  const key = await keyOf(text);
  // Also those from before a restart of the browser.
  const stored = state.known[key]
    ? await findCheck(state.known[key])
    : (await listChecks()).find((check) => check.input.selectionText === text && !check.isPrivate);
  if (stored && isCurrent(stored)) return { ...reply, check: { index: best, runId: stored.runId } };
  // The user deleted it.
  if (state.known[key] && !stored) return { ...reply, skip: [...skip, best] };

  const now = Date.now();
  const waitMs = waitFor(state, now);
  if (waitMs > 0) {
    if (state.pausedUntil > now) await showOnIcon(tab.id, "paused");
    return { ...reply, waitMs };
  }
  // The user's own checks go first, and without the filter every result would be grey.
  const isBusy = (await listLiveChecks()).some((check) => check.state !== "done");
  const isReady = await isModelReady("relevance");
  if (!isReady) await showOnIcon(tab.id, "download");
  if (isBusy || !isReady) return { ...reply, waitMs: MIN_GAP_MS / 5 };

  const runId = crypto.randomUUID();
  state.started = [...state.started.filter((time) => now - time < HOUR_MS), now];
  state.known = Object.fromEntries([...Object.entries(state.known), [key, runId]].slice(-MAX_KNOWN));
  await writeState(state);
  await countOnIcon(tab.id);
  // Without the title of the page: with it, any paragraph of an article would turn green
  // because the headline is widely reported.
  await start({ runId, tabId: tab.id, input: { selectionText: text, url: tab.url, title: "" } });
  return { ...reply, check: { index: best, runId }, waitMs: MIN_GAP_MS };
}

// ---------- The toolbar icon ----------
const ICON_STATES = {
  on: { text: "on", title: "automatic checks are on for this website. Nothing on this page was checked yet" },
  download: { text: "↓", title: "automatic checks start when the on-device model is downloaded. Settings show how far it is" },
  paused: { text: "!", title: "automatic checks pause for up to 15 minutes, because Google News did not answer" },
  cloud: { text: "off", title: "automatic checks do not run in Cloud AI mode" },
  off: { text: "", title: "your checks" }
};

async function writeOnIcon(tabId, text, title) {
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ tabId, color: "#55617a" }),
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setTitle({ tabId, title: `InfoVerify: ${title}` })
  ]).catch(() => {});
}

// Pages that were waiting for the model.
export async function noteModelReady() {
  const { sites } = await getAutoSettings();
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
  if (coverage?.reason !== "newsFailed") return;
  await inOrder(async () => writeState({ ...await readState(), pausedUntil: Date.now() + PAUSE_MS }));
}

// From the menu of the toolbar icon. The list in Settings shows what came of it.
export async function toggleSite(url) {
  const site = siteOf(url);
  if (site) {
    // Chrome only asks right after the click, so before the settings are read. It does
    // not ask again for a website that has the access.
    const allowed = requestAccess(site);
    const known = findSite((await getAutoSettings()).sites, url);
    if (known) await removeSite(known);
    else if (await allowed) await addSite(site);
  }
  await chrome.tabs.create({ url: "src/options/options.html#auto" });
}
