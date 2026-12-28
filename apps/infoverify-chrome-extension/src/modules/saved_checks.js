// ---------- The database of finished checks ----------
// On this device only. IndexedDB, because chrome.storage.local ends at 10 MB, which is about
// 1300 checks, and can only find the checks of a page by reading all of them.
const NAME = "infoverify";
const STORE = "checks";
const CHANNEL = "saved-checks";

export const withoutHash = (url) => String(url || "").split("#")[0];

let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "runId" });
      store.createIndex("page", "pages", { multiEntry: true });
      store.createIndex("time", "startedAt");
      store.createIndex("kindAndTime", ["kind", "startedAt"]);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

// Resolves to the result of the request that `work` returns, once everything is stored.
async function transact(mode, work) {
  const transaction = (await open()).transaction(STORE, mode);
  const request = work(transaction.objectStore(STORE));
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
  });
  return request?.result;
}

const read = (work) => transact("readonly", work);

async function write(work) {
  const result = await transact("readwrite", work);
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(null);
  channel.close();
  return result;
}

// Also hears what other pages of the extension and the background script change.
export function onSavedChange(listener) {
  new BroadcastChannel(CHANNEL).onmessage = () => listener();
}

const kindOf = ({ isAuto }) => (isAuto ? "auto" : "own");
const pagesOf = ({ input, pages = [] }) => [...new Set([input.url, ...pages].map(withoutHash))];
const before = (time) => IDBKeyRange.upperBound(time, true);

export const findSaved = async (runId) => (await read((store) => store.get(runId)))?.check ?? null;

export const listSaved = async () => (await read((store) => store.getAll())).map(({ check }) => check);

// `page` without its hash.
export const listSavedOn = async (page) => (await read((store) => store.index("page").getAll(page))).map(({ check }) => check);

export const countSavedBefore = (time) => read((store) => store.index("time").count(before(time)));

export const save = (...checks) => write((store) => {
  for (const check of checks) store.put({ runId: check.runId, startedAt: check.startedAt, kind: kindOf(check), pages: pagesOf(check), check });
});

export const removeSaved = (runIds) => write((store) => {
  for (const runId of runIds) store.delete(runId);
});

// Resolves to the run ids of those that were removed.
export async function removeSavedBefore(time) {
  const runIds = await read((store) => store.index("time").getAllKeys(before(time)));
  if (runIds.length > 0) await removeSaved(runIds);
  return runIds;
}

// Keeps the newest `max` of the same kind as `check`.
export async function removeOldestLike(check, max) {
  const kind = kindOf(check);
  const runIds = await read((store) => store.index("kindAndTime").getAllKeys(IDBKeyRange.bound([kind], [kind, Infinity])));
  if (runIds.length > max) await removeSaved(runIds.slice(0, -max));
}
