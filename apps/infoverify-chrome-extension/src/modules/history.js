// ---------- Where checks are stored ----------
// One entry per check. Those in progress are in session storage, which Chrome keeps in
// memory. Finished ones move to local storage, on this device only, so that they can be
// found again; the history page lists both.
import { reportError } from "./logging.js";

const PREFIX = "check:";
const MAX_SAVED = 200;
// Finished checks that must not be saved stay until the browser closes, so that their
// card still works.
const MAX_UNSAVED = 50;

const keyOf = (runId) => PREFIX + runId;

export const isCheckKey = (key) => key.startsWith(PREFIX);

async function readAll(area) {
  const keys = (await area.getKeys()).filter(isCheckKey);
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

async function keepUntilClosed(check) {
  await setLive(check);
  const finished = (await listLiveChecks()).filter(({ state }) => state === "done");
  await removeOldest(chrome.storage.session, finished, MAX_UNSAVED);
}

// `keep`: in the history, not only until the browser closes.
export async function saveFinished(check, keep) {
  if (!keep) return keepUntilClosed(check);
  // The tab is gone after a restart, and its id may then belong to another one.
  const { cardTab, stage, isPrivate, ...saved } = check;
  try {
    await chrome.storage.local.set({ [keyOf(check.runId)]: saved });
  } catch (err) {
    // Storage is full: the result is still worth showing.
    reportError("history", err);
    return keepUntilClosed(check);
  }
  await chrome.storage.session.remove(keyOf(check.runId));
  await removeOldest(chrome.storage.local, await readAll(chrome.storage.local), MAX_SAVED);
}

export async function deleteChecks(runIds) {
  const keys = runIds.map(keyOf);
  await Promise.all([chrome.storage.session.remove(keys), chrome.storage.local.remove(keys)]);
}
