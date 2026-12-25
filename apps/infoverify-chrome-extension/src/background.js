// ---------- Starts checks and routes their results to the card and the panel ----------
// The check itself runs in the offscreen document. Its state is kept in session
// storage, because this script is stopped whenever it is idle.
import { GOOGLE_NEWS_ORIGIN } from "./panel/modules/constants.js";
import { getPreferredOutputLanguage } from "./panel/modules/language.js";
import { errorResult } from "./panel/modules/normalize.js";
import { getCheckSettings, getPreferredAnalysisMode } from "./panel/modules/settings.js";
import { formatError } from "./panel/modules/utils.js";
import { buildCardView } from "./card/card_view.js";

const MENU_ID_VERIFY = "infoverify.verifySelection";
const PANEL_PATH = "src/panel/panel.html";
const OFFSCREEN_PATH = "src/offscreen/offscreen.html";

chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.create({
    id: MENU_ID_VERIFY,
    title: "Fact Check the Info",
    contexts: ["selection"]
  });
  await chrome.sidePanel.setOptions({ enabled: true, path: PANEL_PATH });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id || info.menuItemId !== MENU_ID_VERIFY || !info.selectionText?.trim()) return;

  // The permission prompt and the side panel only open in direct response to the
  // click, so both are called before anything is awaited.
  const permission = requestGoogleNewsPermission();
  const shown = canShowCard(tab)
    ? showCard(tab.id).catch(() => openPanelWindow())
    : openPanel(tab.id);
  const input = {
    selectionText: info.selectionText.trim(),
    url: tab.url || "",
    title: tab.title || "",
    capturedAt: new Date().toISOString()
  };
  void startCheck({ tabId: tab.id, input, shown, permission });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "CHECK_UPDATE") void updateCheck(message.runId, message.change);
  if (message?.type === "RECHECK") void recheck();
  // A click on the card. The panel must open before anything is awaited.
  if (message?.type === "CARD_ACTION" && sender.tab) {
    if (message.action === "settings") void chrome.runtime.openOptionsPage();
    else void openPanel(sender.tab.id);
  }
});

function requestGoogleNewsPermission() {
  try {
    return chrome.permissions.request({ origins: [GOOGLE_NEWS_ORIGIN] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

// ---------- Where the result is shown ----------
// Chrome lets no extension draw on its own pages or the Web Store.
function canShowCard(tab) {
  try {
    const { protocol, hostname, pathname } = new URL(tab.url);
    if (protocol !== "https:" && protocol !== "http:") return false;
    if (hostname === "chromewebstore.google.com") return false;
    return !(hostname === "chrome.google.com" && pathname.startsWith("/webstore"));
  } catch {
    return false;
  }
}

// Needs no access to websites: the right-click grants it for this page only.
async function showCard(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/card/card.js"],
    injectImmediately: true
  });
}

function openPanel(tabId) {
  return chrome.sidePanel.open({ tabId }).catch(() => openPanelWindow());
}

// For when the click no longer counts, e.g. a page that refused the card.
async function openPanelWindow() {
  await chrome.windows.create({ url: PANEL_PATH, type: "popup", width: 420, height: 720 });
}

function sendToCard(tabId, message) {
  // Fails when the card was closed or the page has changed.
  return chrome.tabs.sendMessage(tabId, message, { frameId: 0 }).catch(() => {});
}

async function updateCard(verification) {
  const view = buildCardView(verification, await getPreferredOutputLanguage());
  await sendToCard(verification.tabId, { type: "CARD_VIEW", view });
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

async function startCheck({ tabId, input, shown, permission }) {
  const runId = crypto.randomUUID();
  const mode = await getPreferredAnalysisMode();
  const verification = { state: "loading", mode, runId, tabId, input, startedAt: Date.now() };
  queue = queue.then(async () => {
    const previous = await getCurrent();
    // One check runs at a time, so a card in another tab would never finish.
    if (previous && previous.tabId !== tabId) await sendToCard(previous.tabId, { type: "CARD_CLOSE" });
    await chrome.storage.session.set({ currentVerification: verification });
  }).catch((err) => console.error("[InfoVerify] start failed", err));
  await queue;

  try {
    await shown;
    await updateCard(verification);
    await permission;
    const settings = await getCheckSettings(mode);
    // Another check may have started while the permission prompt was open.
    if ((await getCurrent())?.runId === runId) await runInOffscreen({ type: "RUN_CHECK", runId, mode, input, settings });
  } catch (err) {
    const result = errorResult({ input, mode, message: formatError(err) });
    await updateCheck(runId, { state: "done", result });
  }
}

async function recheck() {
  const current = await getCurrent();
  if (current?.input) await startCheck({ tabId: current.tabId, input: current.input });
}

// ---------- Offscreen document ----------
let creating = null;

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length > 0 && !creating) return;
  creating ??= chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ["WORKERS", "DOM_PARSER"],
    justification: "Reads Google News results and filters them with an on-device model."
  }).finally(() => {
    creating = null;
  });
  await creating;
}

async function runInOffscreen(message) {
  await ensureOffscreen();
  const received = await chrome.runtime.sendMessage(message).catch(() => false);
  if (received) return;
  // It closes itself when idle, possibly just now.
  await ensureOffscreen();
  if (!(await chrome.runtime.sendMessage(message))) throw new Error("The check could not be started.");
}
