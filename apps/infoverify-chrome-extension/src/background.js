// ---------- The background script: which event starts what ----------
// The work itself is in background/. Chrome stops this script whenever it is idle and
// starts it for the next event, so every listener is added here, right at the start.
import { answerReader, startReader } from "./auto/auto_check.js";
import { registerReader } from "./auto/sites.js";
import { showStoredCheck } from "./background/cards.js";
import { checkAgain, checkSelection, redoUncompared, removeChecks, removeOldChecks, reuseCheck, startAutoCheck, updateCheck } from "./background/checks.js";
import { checkImageText, updateImage } from "./background/images.js";
import { createMenus, onMenuClick } from "./background/menus.js";
import { addModel, downloadMissingModels, onModelDownload, removeModel } from "./background/models.js";
import { sendToOffscreen } from "./background/offscreen.js";
import { inOrder } from "./background/order.js";
import { restoreMarks } from "./background/pages.js";
import { openPanel } from "./background/panel.js";
import { resumeLostChecks } from "./background/recovery.js";
import { removeCloudMode } from "./modules/cloud_removal.js";
import { giveTextIds, ignoreCheck } from "./modules/history.js";
import { moveSavedChecks } from "./modules/history_move.js";
import { removeOutdatedFiles } from "./modules/local_models.js";
import { removeOldSettings } from "./modules/settings.js";
import { onButtonChange, registerButton } from "./select/select_access.js";

const WELCOME_PATH = "src/welcome/welcome.html";
// The last version that changed what is saved or sent. The store wants users of earlier ones
// to be told, and the welcome page says it.
const DATA_USE_CHANGED_IN = "0.3.0";
const isOlder = (version, other) => version.localeCompare(other, "en", { numeric: true }) < 0;

function startPageScripts() {
  void registerReader();
  void registerButton();
}

// ---------- Installation and start ----------
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  createMenus();
  // First: the others below find the checks in the database.
  if (reason === "update") void inOrder(moveSavedChecks);
  if (reason === "update") void inOrder(removeCloudMode);
  startPageScripts();
  // Also after an update, for users of versions that waited for a click.
  void downloadMissingModels();
  void removeOutdatedFiles().catch(() => {});
  if (reason === "update") void inOrder(giveTextIds);
  if (reason === "update") void removeOldSettings();
  if (reason === "install" || (reason === "update" && previousVersion && isOlder(previousVersion, DATA_USE_CHANGED_IN))) void chrome.tabs.create({ url: WELCOME_PATH });
});

// Continues a download that was cut off when the browser closed.
chrome.runtime.onStartup.addListener(() => {
  void downloadMissingModels();
  startPageScripts();
});

// ---------- What the user does in Chrome ----------
chrome.contextMenus.onClicked.addListener(onMenuClick);
chrome.action.onClicked.addListener(openPanel);
// The user can take the access to a website back in Chrome's settings.
chrome.permissions.onRemoved.addListener(() => void registerReader());
onButtonChange(() => void registerButton());

// Chrome lets the extension back into a tab after a reload, until it shows another website,
// and into the websites with automatic checks at any time. Elsewhere it does not say the
// address, and nothing happens.
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  // Some pages change their address without loading a new page.
  if (tab.url && (change.status === "complete" || change.url)) void restoreMarks(tab);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.autoSites) void registerReader();
  if (areaName === "local" && changes.historyDays) void removeOldChecks();
});

// ---------- Messages from pages and from the offscreen document ----------
// Before the page has loaded completely, which can take long.
function startReading(sender) {
  if (sender.tab) void restoreMarks(sender.tab);
  return startReader(sender);
}

const autoWork = {
  start: startAutoCheck,
  reuse: reuseCheck,
  choose: (paragraphs) => sendToOffscreen({ type: "CHOOSE", paragraphs }),
  isByline: async (text) => (await sendToOffscreen({ type: "IS_BYLINE", text })).isByline
};

// Those that get an answer.
const answers = {
  AUTO_START: (message, sender) => startReading(sender),
  AUTO_READ: ({ paragraphs }, sender) => answerReader(sender, paragraphs, autoWork)
};

const actions = {
  CHECK_UPDATE: ({ runId, change }) => updateCheck(runId, change),
  CARD_READY: ({ runId }, sender) => showStoredCheck(runId, sender),
  CHECK_AGAIN: checkAgain,
  // From the button next to selected text. Its access to all websites includes Google News.
  CHECK_SELECTION: ({ text }, { tab, url }) => checkSelection({ selectionText: text, pageUrl: url }, tab, Promise.resolve()),
  IGNORE_CHECK: ({ runId }) => inOrder(() => ignoreCheck(runId)),
  DELETE_CHECKS: ({ runIds }) => removeChecks(runIds),
  IMAGE_UPDATE: ({ runId, change }) => updateImage(runId, change),
  CHECK_IMAGE_TEXT: checkImageText,
  OPEN_SETTINGS: () => chrome.runtime.openOptionsPage(),
  DOWNLOAD_MISSING_MODELS: downloadMissingModels,
  ADD_MODEL: ({ name }) => addModel(name),
  REMOVE_MODEL: ({ name }) => removeModel(name),
  MODEL_DOWNLOAD: async ({ name, download }) => {
    await onModelDownload(name, download);
    if (name === "news" && download.state === "done") await redoUncompared();
  }
};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const answer = answers[message?.type];
  if (answer) {
    void answer(message, sender).then(respond, () => respond(null));
    return true;
  }
  void actions[message?.type]?.(message, sender);
});

// ---------- Checks that were cut off ----------
chrome.runtime.onConnect.addListener((port) => {
  // Also ends when its last job is done; nothing is lost then.
  if (port.name === "checks") port.onDisconnect.addListener(() => void resumeLostChecks());
});

// Every time this script starts, which includes the start of the browser. Old ones first, so
// that none of them goes on.
void removeOldChecks();
void resumeLostChecks();
