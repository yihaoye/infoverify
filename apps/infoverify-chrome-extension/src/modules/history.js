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
export async function setPending({ runId, mode, input, startedAt }) {
  await chrome.storage.local.set({ [PENDING_PREFIX + runId]: { runId, mode, input, startedAt } });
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
  const { tabId, stage, isPrivate, restarts, ...saved } = check;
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
