// ---------- Images whose text is being read ----------
// In session storage, which Chrome keeps in memory, because the background script stops
// whenever it is idle. The images themselves are not stored. Once the user confirms the
// text, a check takes its place.
//
// { runId, state: "reading" | "ready" | "failed", stage, percent, failure, text, isPart,
//   input: { url, title }, isPrivate, tabId, startedAt }
const PREFIX = "image:";
const MAX_IMAGES = 20;

const keyOf = (runId) => PREFIX + runId;

export async function listImages() {
  const keys = (await chrome.storage.session.getKeys()).filter((key) => key.startsWith(PREFIX));
  return Object.values(await chrome.storage.session.get(keys));
}

export async function findImage(runId) {
  return (await chrome.storage.session.get(keyOf(runId)))[keyOf(runId)] || null;
}

export async function setImage(image) {
  await chrome.storage.session.set({ [keyOf(image.runId)]: image });
  // Of those that nobody confirmed, only the newest stay.
  const extra = (await listImages()).sort((left, right) => right.startedAt - left.startedAt).slice(MAX_IMAGES);
  if (extra.length > 0) await chrome.storage.session.remove(extra.map(({ runId }) => keyOf(runId)));
}

export async function removeImage(runId) {
  await chrome.storage.session.remove(keyOf(runId));
}
