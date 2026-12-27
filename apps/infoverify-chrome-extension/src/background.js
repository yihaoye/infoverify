// ---------- Starts checks and shows their results on the card ----------
// The checks run in the offscreen document, one after another. Their state is kept in
// storage (see history.js), because this script is stopped whenever it is idle.
import { GOOGLE_NEWS_ORIGIN } from "./modules/constants.js";
import { getPreferredOutputLanguage } from "./modules/language.js";
import { errorResult } from "./modules/normalize.js";
import { deleteChecks, findCheck, giveTextIds, isOnPage, listChecks, listLiveChecks, listPending, noteReadAgain, runIdOf, saveFinished, setLive, setPending } from "./modules/history.js";
import { isModelReady, removeOutdatedFiles } from "./modules/local_models.js";
import { getCheckSettings, getPreferredAnalysisMode, historyEnabled, isFilterDeleted, neededModels, stanceLabelsEnabled } from "./modules/settings.js";
import { formatError } from "./modules/utils.js";
import { buildCardView, buildMark } from "./card/card_view.js";
import { answerReader, noteFinished, noteModelChange, startReader, toggleSite } from "./auto/auto_check.js";
import { registerReader } from "./auto/sites.js";
import { isCurrent, isReusable } from "./modules/outcome.js";
import { findImage, listImages, removeImage, setImage } from "./ocr/image_store.js";
import { buildImageView } from "./ocr/image_view.js";

const MENU_ID_VERIFY = "infoverify.verifySelection";
const MENU_ID_IMAGE = "infoverify.verifyImage";
const MENU_ID_SITE = "infoverify.toggleSite";
const OFFSCREEN_PATH = "src/offscreen/offscreen.html";
const HISTORY_PATH = "src/history/history.html";
const WELCOME_PATH = "src/welcome/welcome.html";

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.contextMenus.create({
    id: MENU_ID_VERIFY,
    title: "Fact Check the Info",
    contexts: ["selection"]
  });
  chrome.contextMenus.create({
    id: MENU_ID_IMAGE,
    title: "Fact Check the Text in This Image",
    contexts: ["image"]
  });
  // In the menu of the toolbar icon.
  chrome.contextMenus.create({
    id: MENU_ID_SITE,
    title: "Automatic checks on this website: on/off",
    contexts: ["action"]
  });
  void registerReader();
  // Also after an update, for users of versions that waited for a click.
  void downloadMissingModels();
  void removeOutdatedFiles().catch(() => {});
  if (reason === "update") void inOrder(giveTextIds);
  if (reason === "install") void chrome.tabs.create({ url: WELCOME_PATH });
});

// Continues a download that was cut off when the browser closed.
chrome.runtime.onStartup.addListener(() => {
  void downloadMissingModels();
  void registerReader();
});

// The user can take the access to a website back in Chrome's settings.
chrome.permissions.onRemoved.addListener(() => void registerReader());

chrome.action.onClicked.addListener(() => void chrome.tabs.create({ url: HISTORY_PATH }));

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && (changes.analysisMode || changes.stanceLabels)) void downloadMissingModels();
  // Also when they were turned off on another computer.
  if (areaName === "sync" && changes.stanceLabels && !changes.stanceLabels.newValue) void sendToOffscreen({ type: "DELETE_MODEL", name: "stance" });
  if (areaName === "local" && changes.autoSites) void registerReader();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID_SITE) void toggleSite(tab?.url);
  if (info.menuItemId === MENU_ID_IMAGE && tab?.id && info.srcUrl) void startImage(info, tab);
  if (!tab?.id || info.menuItemId !== MENU_ID_VERIFY || !info.selectionText?.trim()) return;

  // Granted when the extension is installed, and then Chrome asks nothing. The user can
  // take it back in Chrome's settings; Chrome then asks, but only in direct response to
  // the click, so this comes before anything is awaited.
  void checkSelection(info, tab, requestGoogleNewsPermission());
});

async function checkSelection(info, tab, permission) {
  const runId = await runIdOf(info.selectionText, tab.incognito);
  // The welcome page has texts to try. It is not where they come from.
  const isOwnPage = Boolean(info.pageUrl?.startsWith(chrome.runtime.getURL("")));
  const marked = isOwnPage ? markOwnText(tab.id, runId) : markText(tab.id, runId);
  const shown = marked.then(() => (isOwnPage ? null : tab.id), async () => {
    await openCardWindow(runId);
    return null;
  });
  const input = {
    selectionText: info.selectionText.trim(),
    url: isOwnPage ? "" : tab.url || "",
    title: isOwnPage ? "" : tab.title || ""
  };
  const settings = { mode: await getPreferredAnalysisMode(), stanceLabels: await stanceLabelsEnabled() };
  if (isReusable(await findCheck(runId), settings)) {
    await reuseCheck(runId, { url: input.url, tabId: await shown.catch(() => null), isAuto: false });
    return;
  }
  // Nothing from an incognito window is kept.
  await startCheck({ runId, input, isPrivate: tab.incognito, shown, permission });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const answer = { AUTO_START: startReading, AUTO_READ: (reader) => answerReader(reader, message.paragraphs, startAutoCheck, reuseCheck) }[message?.type];
  if (answer) {
    void answer(sender).then(respond, () => respond(null));
    return true;
  }
  if (message?.type === "CHECK_UPDATE") void updateCheck(message.runId, message.change);
  if (message?.type === "CARD_READY") void showStoredCheck(message.runId, sender);
  if (message?.type === "CHECK_AGAIN") void checkAgain(message, sender);
  if (message?.type === "IMAGE_UPDATE") void updateImage(message.runId, message.change);
  if (message?.type === "CHECK_IMAGE_TEXT") void checkImageText(message, sender);
  if (message?.type === "DELETE_CHECKS") void removeChecks(message.runIds);
  if (message?.type === "OPEN_SETTINGS") void chrome.runtime.openOptionsPage();
  if (message?.type === "DOWNLOAD_MISSING_MODELS") void downloadMissingModels();
  if (message?.type === "ADD_MODEL") void addModel(message.name);
  if (message?.type === "REMOVE_MODEL") void removeModel(message.name);
  if (message?.type === "MODEL_DOWNLOAD") void onModelDownload(message.name, message.download);
});

function requestGoogleNewsPermission() {
  try {
    return chrome.permissions.request({ origins: [GOOGLE_NEWS_ORIGIN] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

// ---------- Models ----------
// Downloaded in the offscreen document, since it takes longer than this script lives.
// One at a time, the most useful first: the next one starts when this one is done.
async function downloadMissingModels() {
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

async function addModel(name) {
  await saveChoice[name]?.(true);
  await sendToOffscreen({ type: "DOWNLOAD_MODEL", name });
}

async function removeModel(name) {
  await saveChoice[name]?.(false);
  await sendToOffscreen({ type: "DELETE_MODEL", name });
}

// `download`: { state: "running" | "done" | "failed" | "deleted", percent }, by model.
async function onModelDownload(name, download) {
  await inOrder(async () => {
    const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
    await chrome.storage.session.set({ modelDownloads: { ...modelDownloads, [name]: download } });
  });
  if (name === "relevance" && ["done", "deleted"].includes(download.state)) await noteModelChange();
  if (download.state === "done") await downloadMissingModels();
}

// Downloads that ended with the offscreen document. The next check or a visit to Settings
// starts those again that are needed.
async function failLostDownloads() {
  const known = await chrome.runtime.sendMessage({ type: "LIST_DOWNLOADS" }).catch(() => null) || [];
  await inOrder(async () => {
    const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
    const lost = Object.entries(modelDownloads).filter(([name, { state }]) => state === "running" && !known.includes(name));
    if (lost.length === 0) return;
    const failed = Object.fromEntries(lost.map(([name, download]) => [name, { ...download, state: "failed" }]));
    await chrome.storage.session.set({ modelDownloads: { ...modelDownloads, ...failed } });
  });
}

// ---------- Where the result is shown ----------
// Needs no access to websites: the right-click grants it for this page only.
// Fails on Chrome's own pages and the Web Store, where no extension may draw.
async function markText(tabId, runId) {
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["src/card/card.js", "src/page/marks.js"], injectImmediately: true });
  await chrome.scripting.executeScript({ target, func: (id) => globalThis.infoverifyMarks.start(id), args: [runId], injectImmediately: true });
}

// Chrome injects nothing into the extension's own pages. The welcome page has the scripts
// already; the others do not answer.
async function markOwnText(tabId, runId) {
  if (!(await chrome.tabs.sendMessage(tabId, { type: "MARK_SELECTION", runId }))) throw new Error("This page has no marks.");
}

// Chrome lets the extension back into a tab after a reload, until it shows another website,
// and into the websites with automatic checks at any time. Elsewhere it does not say the
// address, and nothing happens.
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  // Some pages change their address without loading a new page.
  if (tab.url && (change.status === "complete" || change.url)) void restoreMarks(tab);
});

// The text that was selected, also when the user then had another one checked.
const markedText = ({ input }) => input.original || (input.edited ? "" : input.selectionText);

// Puts the marks of earlier checks back on their texts. A text from an image is not on the page.
async function restoreMarks(tab) {
  if (!/^https?:/.test(tab.url)) return;
  const checks = (await listChecks()).filter((check) => markedText(check) && isOnPage(check, tab.url) && Boolean(check.isPrivate) === tab.incognito && isCurrent(check));
  if (checks.length === 0) return;
  const language = await getPreferredOutputLanguage();
  const marks = checks.map((check) => ({ runId: check.runId, text: markedText(check), isAuto: Boolean(check.isAuto), view: buildMark(check, language) }));
  const target = { tabId: tab.id };
  try {
    await chrome.scripting.executeScript({ target, files: ["src/card/card.js", "src/page/marks.js"] });
    await chrome.scripting.executeScript({ target, func: (list) => globalThis.infoverifyMarks.restore(list), args: [marks] });
  } catch {
    // The tab went on to another page, or Chrome does not allow it here.
  }
}

// Before the page has loaded completely, which can take long.
function startReading(sender) {
  if (sender.tab) void restoreMarks(sender.tab);
  return startReader(sender);
}

async function openCardWindow(runId) {
  await chrome.windows.create({ url: `src/card/window.html?run=${runId}`, type: "popup", width: 400, height: 560 });
}

// `tabIds` are the tabs with the marked text, or null. The small window and the history
// page hear every message and pick theirs. Either fails when nobody listens.
function tellPages(message, ...tabIds) {
  return Promise.all([
    chrome.runtime.sendMessage(message).catch(() => {}),
    ...tabIds.filter((id) => id != null).map((id) => chrome.tabs.sendMessage(id, message, { frameId: 0 }).catch(() => {}))
  ]);
}

async function updateCard(check) {
  const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
  const language = await getPreferredOutputLanguage();
  const view = buildCardView(check, language, await isFilterDeleted() ? "deleted" : modelDownloads.relevance?.state);
  await tellPages({ type: "CARD_VIEW", runId: check.runId, view, mark: buildMark(check, language) }, check.tabId, ...(check.otherTabs || []));
}

// For a card that was just opened, in the page of `sender` or in one of our own.
async function showStoredCheck(runId, sender) {
  const check = await findCheck(runId);
  const tabId = pageTabOf(sender);
  const image = check ? null : await findImage(runId);
  if (check) await updateCard({ ...check, tabId, otherTabs: [] });
  else if (image) await showImage({ ...image, tabId });
  else await tellPages({ type: "CHECKS_GONE", runIds: [runId] }, tabId);
}

// null for the history page and the small window.
function pageTabOf(sender) {
  return sender.url?.startsWith(chrome.runtime.getURL("")) ? null : sender.tab?.id ?? null;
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
      if (next.isAuto) await noteFinished(next.result);
      await saveFinished(next, keep);
      const translationPending = next.result.coverage?.translationPending;
      if (translationPending) await chrome.storage.session.set({ translationPending });
    } else {
      await setLive(next);
    }
    await updateCard(next);
  });
}

// Checks that this script is still preparing, which the offscreen document does not know yet.
const starting = new Set();

// `shown` resolves to the tab with the marked text, or to null when the card is elsewhere.
async function startCheck({ runId, input, isPrivate, isAuto = false, shown, permission }) {
  starting.add(runId);
  const mode = await getPreferredAnalysisMode();
  const stanceLabels = await stanceLabelsEnabled();
  const pages = (await findCheck(runId))?.pages || [];
  await inOrder(async () => {
    const isBusy = (await listLiveChecks()).some((check) => check.state !== "done" && check.runId !== runId);
    const check = { state: "loading", stage: isBusy ? "waiting" : "prepare", startedAt: Date.now(), mode, stanceLabels, runId, input, pages, isPrivate, isAuto };
    await setLive(check);
    // Nobody waits for an automatic one after a restart.
    if (!isPrivate && !isAuto && await historyEnabled()) await setPending(check);
  });

  // Picks up a model that is missing, e.g. after a failed download.
  void downloadMissingModels();
  await updateCheck(runId, { tabId: await shown.catch(() => null) });
  await permission;
  await runCheck({ runId, mode, input, isAuto });
}

// The same text again: its check is shown in this tab too, and nothing is searched.
async function reuseCheck(runId, { url, tabId, isAuto = true }) {
  let check = null;
  await inOrder(async () => {
    check = await noteReadAgain(runId, { url, tabId, isAuto });
  });
  if (check) await updateCard({ ...check, tabId, otherTabs: [] });
}

function startAutoCheck({ runId, input, tabId }) {
  return startCheck({ runId, input, isPrivate: false, isAuto: true, shown: Promise.resolve(tabId), permission: Promise.resolve() });
}

async function runCheck({ runId, mode, input, isAuto = false }) {
  starting.add(runId);
  try {
    await sendToOffscreen({ type: "RUN_CHECK", runId, mode, input, isAuto, settings: await getCheckSettings(mode) });
  } catch (err) {
    await updateCheck(runId, { state: "done", result: errorResult({ mode, message: formatError(err) }) });
  } finally {
    starting.delete(runId);
  }
}

// ---------- Text in images ----------
// Only on request, never for automatic checks. The user confirms the text that was read,
// and that text is then checked like any other.
async function startImage(info, tab) {
  const runId = crypto.randomUUID();
  // The image first: the card could cover it.
  const image = await getImage(info, tab).catch(() => null);
  let tabId = tab.id;
  starting.add(runId);
  try {
    await inOrder(() => setImage({
      runId, startedAt: Date.now(), ...(image ? { state: "reading", stage: "reading" } : { state: "failed", failure: "access" }), isPart: Boolean(image?.isPart),
      input: { url: tab.url || "", title: tab.title || "" }, isPrivate: tab.incognito, tabId
    }));
    await openCardNearImage(tab.id, runId, info).catch(async () => {
      tabId = null;
      await updateImage(runId, { tabId });
      await openCardWindow(runId);
    });
    if (image) await sendToOffscreen({ type: "READ_IMAGE", runId, image });
  } catch (err) {
    console.error("[InfoVerify] image", err);
    await updateImage(runId, { state: "failed", failure: "read" });
  } finally {
    starting.delete(runId);
  }
}

// { dataUrl, crop, isPart }, or null. Needs no access to the website of the image: where
// that does not let the page read it, a picture of the visible page is used.
async function getImage({ srcUrl, frameId = 0 }, { id: tabId, windowId }) {
  const target = { tabId, frameIds: [frameId] };
  await chrome.scripting.executeScript({ target, files: ["src/page/image.js"], injectImmediately: true });
  const [{ result }] = await chrome.scripting.executeScript({ target, func: (url) => globalThis.infoverifyImage.read(url), args: [srcUrl], injectImmediately: true });
  if (result.dataUrl) return { dataUrl: result.dataUrl, crop: null, isPart: false };
  const { part, viewWidth } = result;
  // Where an embedded frame is on the page is not known.
  if (frameId !== 0 || !part || part.width < 1 || part.height < 1) return null;
  // The user may have gone to another tab meanwhile.
  if (!(await chrome.tabs.get(tabId)).active) return null;
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  return { dataUrl, crop: { ...part, viewWidth }, isPart: !part.isWhole };
}

async function openCardNearImage(tabId, runId, { srcUrl, frameId }) {
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["src/card/card.js"], injectImmediately: true });
  await chrome.scripting.executeScript({
    target,
    func: (id, url) => globalThis.infoverifyCard.open({ runId: id, near: url && globalThis.infoverifyImage.find(url) }),
    args: [runId, frameId ? "" : srcUrl],
    injectImmediately: true
  });
}

async function showImage(image) {
  await tellPages({ type: "CARD_VIEW", runId: image.runId, view: buildImageView(image, await getPreferredOutputLanguage()) }, image.tabId);
}

function updateImage(runId, change) {
  return inOrder(async () => {
    const image = await findImage(runId);
    if (!image) return;
    const next = { ...image, ...change };
    await setImage(next);
    await showImage(next);
  });
}

async function checkImageText({ runId, text }, sender) {
  const selectionText = String(text || "").trim();
  let image = null;
  // Taken out in order, so that a second click finds nothing.
  await inOrder(async () => {
    image = await findImage(runId);
    await removeImage(runId);
  });
  if (!image || !selectionText) return;
  await startCheck({
    runId,
    // Like a text the user typed, it is not in the page's own text.
    input: { ...image.input, selectionText, edited: true },
    isPrivate: image.isPrivate,
    shown: Promise.resolve(pageTabOf(sender)),
    permission: Promise.resolve()
  });
}

async function failLostImages(known) {
  const lost = (await listImages()).filter(({ runId, state }) => state === "reading" && !known.includes(runId) && !starting.has(runId));
  for (const { runId } of lost) await updateImage(runId, { state: "failed", failure: "read" });
}

// ---------- Checks that were cut off ----------
// By a restart of the browser, or because the offscreen document ended early.
// One that ends it again and again is given up, so that it does not hold up the others.
const MAX_RESTARTS = 1;

async function resumeLostChecks() {
  const known = await chrome.runtime.sendMessage({ type: "LIST_CHECKS" }).catch(() => null) || [];
  await failLostImages(known);
  await failLostDownloads();
  const lost = [];
  await inOrder(async () => {
    const live = await listLiveChecks();
    const liveIds = new Set(live.map(({ runId }) => runId));
    const beforeRestart = (await listPending()).filter(({ runId }) => !liveIds.has(runId));
    const isLost = ({ runId, state }) => state !== "done" && !known.includes(runId) && !starting.has(runId);
    const cutOff = [...beforeRestart, ...live.sort((left, right) => left.startedAt - right.startedAt)].filter(isLost);
    for (const check of cutOff) {
      // Those that were only waiting did not cause it.
      const wasRunning = check.stage && check.stage !== "waiting";
      const next = { ...check, state: "loading", stage: "waiting", restarts: (check.restarts || 0) + (wasRunning ? 1 : 0) };
      await setLive(next);
      starting.add(check.runId);
      lost.push(next);
    }
  });
  for (const check of lost) {
    if (check.restarts <= MAX_RESTARTS) {
      await runCheck(check);
      continue;
    }
    starting.delete(check.runId);
    await updateCheck(check.runId, { state: "done", result: errorResult({ mode: check.mode, message: formatError("The check ended unexpectedly.") }) });
  }
}

chrome.runtime.onConnect.addListener((port) => {
  // Also ends when its last job is done; nothing is lost then.
  if (port.name === "checks") port.onDisconnect.addListener(() => void resumeLostChecks());
});

// With `text`, checks what the user typed on the card, in the same card and in place
// of the earlier result. Without, checks the text once more.
// Only offered once a check is done, so no late update of the earlier one can arrive.
async function checkAgain({ runId, text }, sender) {
  const earlier = await findCheck(runId);
  if (earlier?.state !== "done") return;
  const { isPrivate, input } = earlier;
  const selectionText = String(text || "").trim();
  await startCheck({
    runId,
    input: selectionText ? { ...input, original: markedText(earlier), selectionText, edited: true } : input,
    isPrivate,
    shown: Promise.resolve(pageTabOf(sender)),
    permission: Promise.resolve()
  });
}

async function removeChecks(runIds) {
  await inOrder(() => deleteChecks(runIds));
  // Saved checks do not say which tab they were made in, so every tab is told.
  const tabs = await chrome.tabs.query({});
  await tellPages({ type: "CHECKS_GONE", runIds }, ...tabs.map((tab) => tab.id));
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

// Every time this script starts, which includes the start of the browser.
void resumeLostChecks();
