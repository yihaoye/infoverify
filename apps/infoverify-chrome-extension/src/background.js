// ---------- Starts checks and shows their results on the card ----------
// The checks run in the offscreen document, one after another. Their state is kept in
// storage (see history.js), because this script is stopped whenever it is idle.
import { GOOGLE_NEWS_ORIGIN } from "./modules/constants.js";
import { getPreferredOutputLanguage } from "./modules/language.js";
import { errorResult } from "./modules/normalize.js";
import { deleteChecks, findCheck, listLiveChecks, saveFinished, setLive } from "./modules/history.js";
import { deleteModel } from "./modules/local_models.js";
import { getCheckSettings, getPreferredAnalysisMode, historyEnabled, neededModels, stanceLabelsEnabled } from "./modules/settings.js";
import { formatError } from "./modules/utils.js";
import { buildCardView } from "./card/card_view.js";

const MENU_ID_VERIFY = "infoverify.verifySelection";
const OFFSCREEN_PATH = "src/offscreen/offscreen.html";
const HISTORY_PATH = "src/history/history.html";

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

chrome.action.onClicked.addListener(() => void chrome.tabs.create({ url: HISTORY_PATH }));

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && (changes.analysisMode || changes.stanceLabels)) void downloadMissingModels();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id || info.menuItemId !== MENU_ID_VERIFY || !info.selectionText?.trim()) return;

  // Chrome shows the permission prompt only in direct response to the click, so
  // it is called before anything is awaited.
  const permission = requestGoogleNewsPermission();
  const runId = crypto.randomUUID();
  const shown = showCard(tab.id).then(() => tab.id, async () => {
    await openCardWindow(runId);
    return null;
  });
  const input = {
    selectionText: info.selectionText.trim(),
    url: tab.url || "",
    title: tab.title || ""
  };
  // Nothing from an incognito window is kept.
  void startCheck({ runId, input, isPrivate: tab.incognito, shown, permission });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "CHECK_UPDATE") void updateCheck(message.runId, message.change);
  if (message?.type === "CARD_READY") void showStoredCheck(message.runId);
  if (message?.type === "CHECK_AGAIN") void checkAgain(message, sender);
  if (message?.type === "DELETE_CHECKS") void removeChecks(message.runIds);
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

// `cardTab` is the tab whose page shows the card. The small window and the history page
// hear every update and pick theirs. Either fails when nobody listens.
async function updateCard(check) {
  const { modelDownload } = await chrome.storage.session.get({ modelDownload: null });
  const view = buildCardView(check, await getPreferredOutputLanguage(), modelDownload?.state === "failed");
  const message = { type: "CARD_VIEW", runId: check.runId, view };
  await Promise.all([
    chrome.runtime.sendMessage(message).catch(() => {}),
    check.cardTab == null ? null : chrome.tabs.sendMessage(check.cardTab, message, { frameId: 0 }).catch(() => {})
  ]);
}

async function showStoredCheck(runId) {
  const check = await findCheck(runId);
  if (check) await updateCard({ ...check, cardTab: null });
}

// ---------- The checks ----------
// Changes are applied one after another; each reads what the last one stored.
let queue = Promise.resolve();
function inOrder(change) {
  queue = queue.then(change).catch((err) => console.error("[InfoVerify] update failed", err));
  return queue;
}

// Ignored once the check was deleted.
function updateCheck(runId, change) {
  return inOrder(async () => {
    const current = (await listLiveChecks()).find((check) => check.runId === runId);
    if (!current) return;
    const next = { ...current, ...change };
    if (next.state === "done") {
      delete next.found;
      const keep = !next.isPrivate && await historyEnabled();
      await saveFinished(next, keep);
      const translationPending = next.result.coverage?.translationPending;
      if (translationPending) await chrome.storage.session.set({ translationPending });
    } else {
      await setLive(next);
    }
    await updateCard(next);
  });
}

// `shown` resolves to the tab with the card, or to null when it is elsewhere.
async function startCheck({ runId, input, isPrivate, shown, permission }) {
  const mode = await getPreferredAnalysisMode();
  await inOrder(async () => {
    const isBusy = (await listLiveChecks()).some((check) => check.state !== "done" && check.runId !== runId);
    await setLive({ state: "loading", stage: isBusy ? "waiting" : "prepare", startedAt: Date.now(), mode, runId, input, isPrivate });
  });

  // Picks up a model that is missing, e.g. after a failed download.
  void downloadMissingModels();
  try {
    await showOnCard(runId, await shown);
    await permission;
    await sendToOffscreen({ type: "RUN_CHECK", runId, mode, input, settings: await getCheckSettings(mode) });
  } catch (err) {
    await updateCheck(runId, { state: "done", result: errorResult({ mode, message: formatError(err) }) });
  }
}

// A page has one card, and the newest check gets it. The earlier ones still finish.
async function showOnCard(runId, cardTab) {
  await inOrder(async () => {
    if (cardTab == null) return;
    for (const check of await listLiveChecks()) {
      if (check.cardTab === cardTab && check.runId !== runId) await setLive({ ...check, cardTab: null });
    }
  });
  await updateCheck(runId, { cardTab });
}

// With `text`, checks what the user typed on the card, in the same card and in place
// of the earlier result. With `newRunId`, checks an old text once more and keeps both.
// Only offered once a check is done, so no late update of the earlier one can arrive.
async function checkAgain({ runId, newRunId, text }, sender) {
  const earlier = await findCheck(runId);
  if (earlier?.state !== "done") return;
  const { isPrivate } = earlier;
  const selectionText = String(text || "").trim();
  const isOwnPage = sender.url?.startsWith(chrome.runtime.getURL(""));
  await startCheck({
    runId: newRunId || runId,
    input: selectionText ? { ...earlier.input, selectionText, edited: true } : earlier.input,
    isPrivate,
    shown: Promise.resolve(isOwnPage ? null : sender.tab?.id ?? null),
    permission: Promise.resolve()
  });
}

async function removeChecks(runIds) {
  await inOrder(() => deleteChecks(runIds));
  // Only one that is waiting or running has something to stop.
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length > 0) await chrome.runtime.sendMessage({ type: "STOP_CHECKS", runIds }).catch(() => {});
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
