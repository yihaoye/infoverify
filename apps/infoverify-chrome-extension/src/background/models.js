// ---------- Downloading and deleting the models ----------
import { noteModelChange } from "../auto/auto_check.js";
import { isModelReady } from "../modules/local_models.js";
import { neededModels } from "../modules/settings.js";
import { sendToOffscreen } from "./offscreen.js";
import { inOrder } from "./order.js";

// Downloaded in the offscreen document, since it takes longer than this script lives.
// One at a time, the most useful first: the next one starts when this one is done.
export async function downloadMissingModels() {
  try {
    for (const name of await neededModels()) {
      if (await isModelReady(name)) continue;
      await sendToOffscreen({ type: "DOWNLOAD_MODEL", name });
      return;
    }
  } catch (err) {
    console.error("[InfoVerify] model download did not start", err);
  }
}

// The user's choice is stored, so that a deleted model does not come back by itself. The
// one that reads images has none: it is downloaded when an image is checked.
const saveChoice = {
  relevance: (isWanted) => chrome.storage.local.set({ filterDeleted: !isWanted }),
  stance: (isWanted) => chrome.storage.sync.set({ stanceLabels: isWanted })
};

export async function addModel(name) {
  await saveChoice[name]?.(true);
  await sendToOffscreen({ type: "DOWNLOAD_MODEL", name });
}

export async function removeModel(name) {
  await saveChoice[name]?.(false);
  await sendToOffscreen({ type: "DELETE_MODEL", name });
}

// `download`: { state: "running" | "done" | "failed" | "deleted", percent }, by model.
export async function onModelDownload(name, download) {
  await inOrder(async () => {
    const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
    await chrome.storage.session.set({ modelDownloads: { ...modelDownloads, [name]: download } });
  });
  if (name === "relevance" && ["done", "deleted"].includes(download.state)) await noteModelChange();
  if (download.state === "done") await downloadMissingModels();
}

// Downloads that ended with the offscreen document. The next check or a visit to Settings
// starts those again that are needed.
export async function failLostDownloads() {
  const known = await chrome.runtime.sendMessage({ type: "LIST_DOWNLOADS" }).catch(() => null) || [];
  await inOrder(async () => {
    const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
    const lost = Object.entries(modelDownloads).filter(([name, { state }]) => state === "running" && !known.includes(name));
    if (lost.length === 0) return;
    const failed = Object.fromEntries(lost.map(([name, download]) => [name, { ...download, state: "failed" }]));
    await chrome.storage.session.set({ modelDownloads: { ...modelDownloads, ...failed } });
  });
}
