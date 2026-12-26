// ---------- Starts checks and shows their results on the card ----------
// The check itself runs in the offscreen document. Its state is kept in session
// storage, because this script is stopped whenever it is idle.
import { GOOGLE_NEWS_ORIGIN } from "./modules/constants.js";
import { getPreferredOutputLanguage } from "./modules/language.js";
import { errorResult } from "./modules/normalize.js";
import { deleteModel } from "./modules/local_models.js";
import { getCheckSettings, getPreferredAnalysisMode, neededModels, stanceLabelsEnabled } from "./modules/settings.js";
import { formatError } from "./modules/utils.js";
import { buildCardView } from "./card/card_view.js";

const MENU_ID_VERIFY = "infoverify.verifySelection";
const OFFSCREEN_PATH = "src/offscreen/offscreen.html";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID_VERIFY,
    title: "Fact Check the Info",
    contexts: ["selection"]
  });
  // Also after an update, for users of versions that waited for a click.
  void downloadMissingModels();
});

// Continues a download that was cut off when the browser closed.
chrome.runtime.onStartup.addListener(() => void downloadMissingModels());

chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && (changes.analysisMode || changes.stanceLabels)) void downloadMissingModels();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id || info.menuItemId !== MENU_ID_VERIFY || !info.selectionText?.trim()) return;

  // Chrome shows the permission prompt only in direct response to the click, so
  // it is called before anything is awaited.
  const permission = requestGoogleNewsPermission();
  const runId = crypto.randomUUID();
  const shown = showCard(tab.id).then(() => "page", async () => {
    await openCardWindow(runId);
    return "window";
  });
  const input = {
    selectionText: info.selectionText.trim(),
    url: tab.url || "",
    title: tab.title || "",
    capturedAt: new Date().toISOString()
  };
  void startCheck({ runId, tabId: tab.id, input, shown, permission });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "CHECK_UPDATE") void updateCheck(message.runId, message.change);
  if (message?.type === "CARD_READY") void updateCheck(message.runId, {});
  if (message?.type === "CHECK_AGAIN") void checkAgain(message.runId, message.text);
  if (message?.type === "OPEN_SETTINGS") void chrome.runtime.openOptionsPage();
  if (message?.type === "DOWNLOAD_MISSING_MODELS") void downloadMissingModels();
  if (message?.type === "MODEL_DOWNLOAD") void onModelDownload(message.download);
});

function requestGoogleNewsPermission() {
  try {
    return chrome.permissions.request({ origins: [GOOGLE_NEWS_ORIGIN] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

// ---------- Model download ----------
// Runs in the offscreen document, since it takes longer than this script lives.
async function downloadMissingModels() {
  try {
    const names = await neededModels();
    if (names.length > 0) await sendToOffscreen({ type: "DOWNLOAD_MODELS", names });
  } catch (err) {
    console.error("[InfoVerify] model download did not start", err);
  }
}

// `download`: { state: "running" | "done" | "failed", percent }, shown in Settings.
async function onModelDownload(download) {
  await chrome.storage.session.set({ modelDownload: download });
  // The labels may have been turned off while their model was downloading.
  if (download.state === "done" && !(await stanceLabelsEnabled())) await deleteModel("stance");
}

// ---------- Where the result is shown ----------
// Needs no access to websites: the right-click grants it for this page only.
// Fails on Chrome's own pages and the Web Store, where no extension may draw.
async function showCard(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/card/card.js"],
    injectImmediately: true
  });
}

async function openCardWindow(runId) {
  await chrome.windows.create({ url: `src/card/window.html?run=${runId}`, type: "popup", width: 400, height: 560 });
}

// Fails when the card was closed or the page has changed.
function sendToCard({ surface, tabId, runId }, message) {
  const sent = surface === "window"
    ? chrome.runtime.sendMessage({ ...message, runId })
    : chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
  return sent.catch(() => {});
}

async function updateCard(verification) {
  if (!verification.surface) return;
  const { modelDownload } = await chrome.storage.session.get({ modelDownload: null });
  const view = buildCardView(verification, await getPreferredOutputLanguage(), modelDownload?.state === "failed");
  await sendToCard(verification, { type: "CARD_VIEW", view });
}

// ---------- The current check ----------
async function getCurrent() {
  const { currentVerification } = await chrome.storage.session.get({ currentVerification: null });
  return currentVerification;
}

// Changes are applied one after another; each reads what the last one stored.
let queue = Promise.resolve();
function updateCheck(runId, change) {
  queue = queue.then(async () => {
    const current = await getCurrent();
    if (current?.runId !== runId) return;
    const next = { ...current, ...change };
    await chrome.storage.session.set({ currentVerification: next });
    await updateCard(next);
  }).catch((err) => console.error("[InfoVerify] update failed", err));
  return queue;
}

async function startCheck({ runId, tabId, input, shown, permission }) {
  const mode = await getPreferredAnalysisMode();
  const verification = { state: "loading", mode, runId, tabId, input, startedAt: Date.now() };
  queue = queue.then(async () => {
    const previous = await getCurrent();
    // One check runs at a time, so a card elsewhere would never finish. On the same
    // page the new card has already replaced it.
    if (previous && (previous.surface === "window" || previous.tabId !== tabId) && previous.runId !== runId) await sendToCard(previous, { type: "CARD_CLOSE" });
    await chrome.storage.session.set({ currentVerification: verification });
  }).catch((err) => console.error("[InfoVerify] start failed", err));
  await queue;

  // Picks up a model that is missing, e.g. after a failed download.
  void downloadMissingModels();
  try {
    await updateCheck(runId, { surface: await shown });
    await permission;
    const settings = await getCheckSettings(mode);
    // Another check may have started while the permission prompt was open.
    if ((await getCurrent())?.runId === runId) await sendToOffscreen({ type: "RUN_CHECK", runId, mode, input, settings });
  } catch (err) {
    const result = errorResult({ mode, message: formatError(err) });
    await updateCheck(runId, { state: "done", result });
  }
}

// Checks what the user typed on the card, in the same card. Only offered once a
// check is done, so no late update of the earlier one can arrive.
async function checkAgain(runId, text) {
  const current = await getCurrent();
  const selectionText = String(text || "").trim();
  if (current?.runId !== runId || current.state !== "done" || !selectionText) return;
  const { tabId, input, surface } = current;
  await startCheck({
    runId,
    tabId,
    input: { ...input, selectionText, edited: true },
    shown: Promise.resolve(surface),
    permission: Promise.resolve()
  });
}

// ---------- Offscreen document ----------
let creating = null;

// Shared by simultaneous callers, because only one document may exist.
function ensureOffscreen() {
  creating ??= createOffscreen().finally(() => {
    creating = null;
  });
  return creating;
}

async function createOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ["WORKERS", "DOM_PARSER"],
    justification: "Reads Google News results, and downloads and runs the on-device model that filters them."
  });
}

async function sendToOffscreen(message) {
  await ensureOffscreen();
  const received = await chrome.runtime.sendMessage(message).catch(() => false);
  if (received) return;
  // It closes itself when idle, possibly just now.
  await ensureOffscreen();
  if (!(await chrome.runtime.sendMessage(message))) throw new Error("The background page did not start.");
}
