// ---------- Where checks are stored ----------
// One entry per check. Those in progress are in session storage, which Chrome keeps in
// memory. Finished ones move to local storage, on this device only, so that they can be
// found again; the history page lists both.
//
// Unfinished ones that may be saved also have a short entry in local storage, so that
// they go on after a restart of the browser.
import { reportError } from "./logging.js";

const PREFIX = "check:";
const PENDING_PREFIX = "pending:";
// Of the user's own checks, and as many automatic ones, so that neither pushes out the other.
const MAX_SAVED = 200;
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

export const withoutHash = (url) => String(url || "").split("#")[0];

// Whether the text of the check was read on the page `url`.
export function isOnPage({ input, pages = [] }, url) {
  return [input.url, ...pages].some((page) => withoutHash(page) === withoutHash(url));
}

// The checks of the page that a tab shows, the newest first. Those made on the welcome page
// have no address.
export async function listChecksOn({ url, incognito }) {
  const page = url.startsWith(chrome.runtime.getURL("")) ? "" : url;
  return (await listChecks()).filter((check) => isOnPage(check, page) && Boolean(check.isPrivate) === incognito);
}

// The check of a text that was read again, perhaps on another page.
export async function noteReadAgain(runId, { url, tabId = null, isAuto }) {
  const key = keyOf(runId);
  const live = await chrome.storage.session.get(key);
  const area = live[key] ? chrome.storage.session : chrome.storage.local;
  const check = live[key] || (await area.get(key))[key];
  if (!check) return null;
  const next = { ...check, isAuto: Boolean(check.isAuto && isAuto) };
  if (url && !isOnPage(check, url)) next.pages = [url, ...(check.pages || [])].slice(0, MAX_PAGES);
  // The tab in which it was started still waits for it.
  if (check.state !== "done" && tabId !== check.tabId) next.otherTabs = [...(check.otherTabs || []), tabId];
  await area.set({ [key]: next });
  return next;
}

// Checks saved by earlier versions had random ids: the newest of each text is kept.
// Those of edited texts and of images belong to no selected text.
export async function giveTextIds() {
  const old = (await readAll(chrome.storage.local)).filter(({ runId, input }) => !TEXT_ID.test(runId) && !input.edited).sort(newestFirst);
  for (const check of old) {
    const runId = await runIdOf(check.input.selectionText);
    const isKnown = await noteReadAgain(runId, { url: check.input.url, isAuto: check.isAuto });
    if (!isKnown) await chrome.storage.local.set({ [keyOf(runId)]: { ...check, runId } });
    await chrome.storage.local.remove(keyOf(check.runId));
  }
}

export const isCheckKey = (key) => key.startsWith(PREFIX);

async function readAll(area, prefix = PREFIX) {
  const keys = (await area.getKeys()).filter((key) => key.startsWith(prefix));
  return Object.values(await area.get(keys));
}

const newestFirst = (left, right) => right.startedAt - left.startedAt;

async function removeOldest(area, checks, max) {
  const extra = checks.sort(newestFirst).slice(max);
  if (extra.length > 0) await area.remove(extra.map(({ runId }) => keyOf(runId)));
}

export const listSavedChecks = () => readAll(chrome.storage.local);

export const replaceSavedCheck = (check) => chrome.storage.local.set({ [keyOf(check.runId)]: check });

export function listLiveChecks() {
  return readAll(chrome.storage.session);
}

// Every check that the history page can show, newest first.
export async function listChecks() {
  const [saved, live] = await Promise.all([readAll(chrome.storage.local), listLiveChecks()]);
  // One that is checked again is in both.
  const byId = new Map([...saved, ...live].map((check) => [check.runId, check]));
  return [...byId.values()].sort(newestFirst);
}

export async function findCheck(runId) {
  const key = keyOf(runId);
  const live = await chrome.storage.session.get(key);
  return live[key] || (await chrome.storage.local.get(key))[key] || null;
}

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

async function keepUntilClosed(check) {
  await setLive(check);
  const finished = (await listLiveChecks()).filter(({ state }) => state === "done");
  await removeOldest(chrome.storage.session, finished, MAX_UNSAVED);
}

// `keep`: in the history, not only until the browser closes.
export async function saveFinished(check, keep) {
  await storeFinished(check, keep);
  await chrome.storage.local.remove(PENDING_PREFIX + check.runId);
}

async function storeFinished(check, keep) {
  if (!keep) return keepUntilClosed(check);
  // The tab is gone after a restart, and its id may then belong to another one.
  const { tabId, otherTabs, stage, isPrivate, restarts, ...saved } = check;
  try {
    await chrome.storage.local.set({ [keyOf(check.runId)]: saved });
  } catch (err) {
    // Storage is full: the result is still worth showing.
    reportError("history", err);
    return keepUntilClosed(check);
  }
  await chrome.storage.session.remove(keyOf(check.runId));
  const sameKind = (await readAll(chrome.storage.local)).filter(({ isAuto }) => Boolean(isAuto) === Boolean(check.isAuto));
  await removeOldest(chrome.storage.local, sameKind, MAX_SAVED);
}

export async function deleteChecks(runIds) {
  const keys = runIds.map(keyOf);
  await Promise.all([chrome.storage.session.remove(keys), chrome.storage.local.remove([...keys, ...runIds.map((runId) => PENDING_PREFIX + runId)])]);
}
