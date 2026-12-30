// ---------- Where checks are stored ----------
// One entry per check. Those in progress are in session storage, which Chrome keeps in
// memory. Finished ones move to the database (saved_checks.js), on this device only, so that
// they can be found again; the history page lists both.
//
// Unfinished ones that may be saved also have a short entry in local storage, so that
// they go on after a restart of the browser.
import { reportError } from "./logging.js";
import { findSaved, listSaved, listSavedOn, onSavedChange, removeOldestLike, removeSaved, removeSavedBefore, save, withoutHash } from "./saved_checks.js";

const PREFIX = "check:";
const PENDING_PREFIX = "pending:";
// Of the user's own checks, and as many automatic ones, so that neither pushes out the other.
export const MAX_SAVED = 1000;
// Finished checks that must not be saved stay until the browser closes, so that their
// card still works.
const MAX_UNSAVED = 50;

const keyOf = (runId) => PREFIX + runId;

// ---------- One check per text ----------
// The run id of a selected text is its hash, so that the same text is found again and is in
// the history once, wherever it was read. Spaces and line breaks do not count: Chrome gives
// them differently than the page. Incognito windows have ids of their own.
const TEXT_ID = /^[tp]-/;
const MAX_PAGES = 20;

export async function runIdOf(text, isPrivate = false) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.replace(/\s+/g, "")));
  return (isPrivate ? "p-" : "t-") + [...new Uint8Array(hash).subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Whether the text of the check was read on the page `url`.
export function isOnPage({ input, pages = [] }, url) {
  return [input.url, ...pages].some((page) => withoutHash(page) === withoutHash(url));
}

// The checks of the page that a tab shows, the newest first. Those made on the welcome page
// have no address.
export async function listChecksOn({ url, incognito }) {
  const page = url.startsWith(chrome.runtime.getURL("")) ? "" : withoutHash(url);
  const [saved, live] = await Promise.all([listSavedOn(page), listLiveChecks()]);
  return newestOfEach(saved, live).filter((check) => isOnPage(check, page) && Boolean(check.isPrivate) === incognito);
}

// The check of a text that was read again, perhaps on another page.
export async function noteReadAgain(runId, { url, tabId = null, isAuto }) {
  const live = await findLive(runId);
  const check = live || await findSaved(runId);
  if (!check) return null;
  // The user wants to see it after all when they check it themselves.
  const next = { ...check, isAuto: Boolean(check.isAuto && isAuto), isIgnored: Boolean(check.isIgnored && isAuto) };
  if (url && !isOnPage(check, url)) next.pages = [url, ...(check.pages || [])].slice(0, MAX_PAGES);
  // The tab in which it was started still waits for it.
  if (check.state !== "done" && tabId !== check.tabId) next.otherTabs = [...(check.otherTabs || []), tabId];
  await (live ? setLive(next) : save(next));
  return next;
}

// Its text gets no mark any more, and automatic checks pass it by.
export async function ignoreCheck(runId) {
  const live = await findLive(runId);
  const check = live || await findSaved(runId);
  if (check) await (live ? setLive : save)({ ...check, isIgnored: true });
}

// Checks saved by earlier versions had random ids: the newest of each text is kept.
// Those of edited texts and of images belong to no selected text.
export async function giveTextIds() {
  const old = (await listSaved()).filter(({ runId, input }) => !TEXT_ID.test(runId) && !input.edited).sort(newestFirst);
  for (const check of old) {
    const runId = await runIdOf(check.input.selectionText);
    const isKnown = await noteReadAgain(runId, { url: check.input.url, isAuto: check.isAuto });
    if (!isKnown) await save({ ...check, runId });
    await removeSaved([check.runId]);
  }
}

export function onChecksChange(listener) {
  onSavedChange(listener);
  chrome.storage.session.onChanged.addListener((changes) => {
    if (Object.keys(changes).some((key) => key.startsWith(PREFIX))) listener();
  });
}

async function readAll(area, prefix) {
  const keys = (await area.getKeys()).filter((key) => key.startsWith(prefix));
  return Object.values(await area.get(keys));
}

const newestFirst = (left, right) => right.startedAt - left.startedAt;

// One that is checked again is in both.
function newestOfEach(saved, live) {
  const byId = new Map([...saved, ...live].map((check) => [check.runId, check]));
  return [...byId.values()].sort(newestFirst);
}

export const listLiveChecks = () => readAll(chrome.storage.session, PREFIX);

// Every check that the history page can show, newest first.
export async function listChecks() {
  return newestOfEach(...await Promise.all([listSaved(), listLiveChecks()]));
}

const findLive = async (runId) => (await chrome.storage.session.get(keyOf(runId)))[keyOf(runId)];

export const findCheck = async (runId) => await findLive(runId) || findSaved(runId);

export async function setLive(check) {
  await chrome.storage.session.set({ [keyOf(check.runId)]: check });
}

// Without `tabId`: after a restart it may belong to another tab.
export async function setPending({ runId, input, startedAt }) {
  await chrome.storage.local.set({ [PENDING_PREFIX + runId]: { runId, input, startedAt } });
}

// Oldest first, as they were queued.
export async function listPending() {
  return (await readAll(chrome.storage.local, PENDING_PREFIX)).sort(newestFirst).reverse();
}

const removePending = (runIds) => chrome.storage.local.remove(runIds.map((runId) => PENDING_PREFIX + runId));

async function keepUntilClosed(check) {
  await setLive(check);
  const extra = (await listLiveChecks()).filter(({ state }) => state === "done").sort(newestFirst).slice(MAX_UNSAVED);
  if (extra.length > 0) await chrome.storage.session.remove(extra.map(({ runId }) => keyOf(runId)));
}

// `keep`: in the history, not only until the browser closes.
export async function saveFinished(check, keep) {
  await storeFinished(check, keep);
  await removePending([check.runId]);
}

async function storeFinished(check, keep) {
  if (!keep) return keepUntilClosed(check);
  // The tab is gone after a restart, and its id may then belong to another one.
  const { tabId, otherTabs, stage, isPrivate, restarts, ...saved } = check;
  try {
    await save(saved);
  } catch (err) {
    // The disk is full: the result is still worth showing.
    reportError("history", err);
    return keepUntilClosed(check);
  }
  await chrome.storage.session.remove(keyOf(check.runId));
  await removeOldestLike(check, MAX_SAVED);
}

// Checks from before this time are deleted when they are kept for `days`.
export const keptSince = (days) => Date.now() - days * 24 * 60 * 60 * 1000;

// Those that never finished too. Resolves to the run ids of the finished ones.
export async function deleteChecksBefore(time) {
  await removePending((await listPending()).filter(({ startedAt }) => startedAt < time).map(({ runId }) => runId));
  return removeSavedBefore(time);
}

export async function deleteChecks(runIds) {
  await Promise.all([chrome.storage.session.remove(runIds.map(keyOf)), removePending(runIds), removeSaved(runIds)]);
}
