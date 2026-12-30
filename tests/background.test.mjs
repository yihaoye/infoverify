// What happens to checks that are cut off. Chrome and the offscreen document are faked.
import test from "node:test";
import assert from "node:assert/strict";
import { emptyDatabase } from "./helpers/database.mjs";
import { listSaved, save } from "../apps/infoverify-chrome-extension/src/modules/saved_checks.js";

const event = () => {
  const listeners = [];
  return { addListener: (listener) => listeners.push(listener), emit: (...args) => listeners.forEach((listener) => listener(...args)) };
};

function fakeArea(stored) {
  return {
    stored,
    async get(query) {
      if (query === null) return structuredClone(stored);
      if (typeof query === "string" || Array.isArray(query)) return structuredClone(Object.fromEntries([query].flat().filter((key) => key in stored).map((key) => [key, stored[key]])));
      return structuredClone(Object.fromEntries(Object.entries(query).map(([key, value]) => [key, stored[key] ?? value])));
    },
    getKeys: async () => Object.keys(stored),
    set: async (values) => void Object.assign(stored, structuredClone(values)),
    remove: async (keys) => [keys].flat().forEach((key) => delete stored[key])
  };
}

// Starts the background script with what is stored; returns what it asked for.
// `saved`: the checks in the database.
let version = 0;
async function startBackground({ session = {}, local = {}, sync = {}, saved = [], running = [] }) {
  await emptyDatabase();
  await save(...saved);
  const requests = [];
  const inputs = [];
  const guesses = [];
  const usesGoogleNews = [];
  const models = [];
  const chrome = {
    runtime: {
      onInstalled: event(), onStartup: event(), onMessage: event(), onConnect: event(),
      getURL: (path) => `chrome-extension://id/${path}`,
      getContexts: async () => [{}],
      sendMessage: async (message) => {
        if (message.type === "LIST_CHECKS") return running;
        if (message.type === "LIST_DOWNLOADS") return [];
        if (/_MODEL$/.test(message.type)) models.push(`${message.type} ${message.name}`);
        if (message.type === "RUN_CHECK") requests.push(message.runId);
        if (message.type === "RUN_CHECK") inputs.push(message.input);
        if (message.type === "RUN_CHECK") guesses.push(message.settings.languageGuess);
        if (message.type === "RUN_CHECK") usesGoogleNews.push(message.settings.useGoogleNews);
        return true;
      }
    },
    storage: { session: fakeArea(session), local: fakeArea(local), sync: fakeArea(sync), onChanged: event() },
    action: { onClicked: event() },
    contextMenus: { onClicked: event(), create() {} },
    permissions: { contains: async () => true, onRemoved: event() },
    tabs: { onUpdated: event(), sendMessage: async () => {}, query: async () => [] },
    scripting: { getRegisteredContentScripts: async () => [], executeScript: async () => [] },
    offscreen: { createDocument: async () => {} },
    // Takes many names for a rare language.
    i18n: { detectLanguage: async (text) => ({ isReliable: !/Dengue/.test(text), languages: [{ language: /anunció|Dengue/.test(text) ? "es" : /Taiz/.test(text) ? "fy" : "en" }] }) }
  };
  globalThis.chrome = chrome;
  version += 1;
  await import(`../apps/infoverify-chrome-extension/src/background.js?${version}`);
  await settle();
  return { chrome, requests, inputs, guesses, usesGoogleNews, models };
}
const savedById = async () => Object.fromEntries((await listSaved()).map((saved) => [saved.runId, saved]));
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

// Old checks are deleted at the start.
const TODAY = Date.now() - 1000;
const DAY = 24 * 60 * 60 * 1000;
const check = (runId, more = {}) => ({ runId, state: "loading", stage: "waiting", startedAt: TODAY + 1, input: { selectionText: runId, url: "", title: "" }, ...more });

test("checks queued before a restart of the browser go on, in order", async () => {
  const { chrome, requests } = await startBackground({ local: { "pending:b": check("b", { startedAt: TODAY + 2 }), "pending:a": check("a", { startedAt: TODAY + 1 }) } });
  assert.deepEqual(requests, ["a", "b"]);
  assert.equal(chrome.storage.session.stored["check:a"].state, "loading");
});

test("checks that still run are left alone", async () => {
  const { requests } = await startBackground({ session: { "check:a": check("a", { stage: "news" }) }, running: ["a"] });
  assert.deepEqual(requests, []);
});

test("checks run again when the offscreen document ends early", async () => {
  const running = ["a", "b"];
  const { chrome, requests } = await startBackground({ session: { "check:a": check("a", { stage: "filtering" }), "check:b": check("b", { startedAt: TODAY + 2 }) }, running });
  const port = { name: "checks", onDisconnect: event() };
  chrome.runtime.onConnect.emit(port);
  running.length = 0;
  port.onDisconnect.emit();
  await settle();
  assert.deepEqual(requests, ["a", "b"]);
});

test("a check that ends it twice is given up, the waiting one goes on", async () => {
  const { chrome, requests } = await startBackground({ session: { "check:a": check("a", { stage: "filtering", restarts: 1 }), "check:b": check("b", { startedAt: TODAY + 2 }) } });
  assert.deepEqual(requests, ["b"]);
  assert.equal((await savedById()).a.result.failed, true);
  assert.equal("check:a" in chrome.storage.session.stored, false);
});

test("finishing or deleting a check also removes its pending entry", async () => {
  const { chrome } = await startBackground({
    session: { "check:a": check("a"), "check:b": check("b") },
    local: { "pending:a": check("a"), "pending:b": check("b") },
    running: ["a", "b"]
  });
  chrome.runtime.onMessage.emit({ type: "CHECK_UPDATE", runId: "a", change: { state: "done", result: { failed: true, summary: "" } } }, {});
  chrome.runtime.onMessage.emit({ type: "DELETE_CHECKS", runIds: ["b"] }, {});
  await settle();
  assert.deepEqual(Object.keys(await savedById()), ["a"]);
  assert.deepEqual(Object.keys(chrome.storage.local.stored), []);
  assert.deepEqual(Object.keys(chrome.storage.session.stored), []);
});

test("a check is remembered for a restart, except in an incognito window", async () => {
  for (const incognito of [false, true]) {
    const { chrome, requests } = await startBackground({});
      chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText: "A text" }, { id: 1, url: "https://a.example/", title: "", incognito });
    await settle();
    assert.equal(requests.length, 1);
    assert.equal(Object.keys(chrome.storage.local.stored).some((key) => key.startsWith("pending:")), !incognito);
  }
});

test("the welcome page opens after the installation, and once after the update that changed the use of data", async () => {
  for (const [reason, previousVersion, count] of [["install", undefined, 1], ["update", "0.2.8", 1], ["update", "1.0.0", 1], ["update", "1.1.0", 0], ["update", "1.10.0", 0], ["chrome_update", undefined, 0]]) {
    const { chrome } = await startBackground({});
    const opened = [];
    chrome.tabs.create = async ({ url }) => opened.push(url);
    chrome.runtime.onInstalled.emit({ reason, previousVersion });
    await settle();
    assert.equal(opened.length, count);
  }
});

test("a text on the welcome page is marked there, and the page does not count as its source", async () => {
  const { chrome } = await startBackground({});
  const sent = [];
  chrome.tabs.sendMessage = async (tabId, message) => sent.push([tabId, message.type]) > 0;
  const url = "chrome-extension://id/src/welcome/welcome.html";
  chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText: "A text", pageUrl: url }, { id: 7, url, title: "Welcome" });
  await settle();
  assert.deepEqual(sent, [[7, "MARK_SELECTION"]]);
  const [{ input }] = Object.values(chrome.storage.session.stored);
  assert.deepEqual(input, { selectionText: "A text", url: "", title: "" });
});

test("the button next to selected text starts a check of it, in the page or on the welcome page", async () => {
  const click = async (chrome, url) => {
    chrome.runtime.onMessage.emit({ type: "CHECK_SELECTION", text: "A text" }, { url, tab: { id: 7, url, title: "Title" } }, () => {});
    await settle();
  };
  const { chrome, inputs } = await startBackground({});
  await click(chrome, "https://a.example/");
  assert.deepEqual(inputs, [{ selectionText: "A text", url: "https://a.example/", title: "Title" }]);
  const own = await startBackground({});
  own.chrome.tabs.sendMessage = async () => true;
  await click(own.chrome, "chrome-extension://id/src/welcome/welcome.html");
  assert.deepEqual(own.inputs, [{ selectionText: "A text", url: "", title: "" }]);
});

test("Google News is searched only when the user turned it on, also with access to all websites", async () => {
  const { setGoogleNews } = await import("../apps/infoverify-chrome-extension/src/modules/settings.js");
  const { chrome, usesGoogleNews } = await startBackground({});
  let answer = false;
  chrome.permissions.request = async () => answer;
  const check = async (wanted) => {
    if (wanted !== undefined) await setGoogleNews(wanted);
    await right(chrome, `Text ${usesGoogleNews.length}`);
    return usesGoogleNews.at(-1);
  };
  assert.equal(await check(), false);
  assert.equal(await check(true), false);
  answer = true;
  assert.equal(await check(true), true);
  assert.equal(await check(false), false);
});

test("the button runs on all websites while it is on and Chrome allows it, and starts no automatic checks", async () => {
  const { turnButtonOff, turnButtonOn } = await import("../apps/infoverify-chrome-extension/src/select/select_access.js");
  const { chrome } = await startBackground({});
  const scripts = new Map();
  const told = [];
  let isAllowed = false;
  let answer = false;
  chrome.permissions.contains = async () => isAllowed;
  chrome.permissions.request = async () => {
    isAllowed ||= answer;
    return isAllowed;
  };
  Object.assign(chrome.scripting, {
    getRegisteredContentScripts: async ({ ids }) => ids.filter((id) => scripts.has(id)).map((id) => ({ id })),
    registerContentScripts: async (list) => list.forEach(({ id, matches }) => scripts.set(id, matches)),
    unregisterContentScripts: async ({ ids }) => ids.forEach((id) => scripts.delete(id))
  });
  chrome.tabs.query = async () => [{ id: 7 }];
  chrome.tabs.sendMessage = async (tabId, { type }) => void told.push(type);
  const stored = chrome.storage.local.stored;
  const change = async (work) => {
    await work();
    chrome.storage.onChanged.emit({ selectButton: {} }, "local");
    await settle();
    return [...scripts];
  };

  // The user declines Chrome's prompt.
  assert.deepEqual(await change(turnButtonOn), []);
  assert.equal(stored.selectButton, undefined);
  answer = true;
  const everywhere = [["select", ["*://*/*"]]];
  assert.deepEqual(await change(turnButtonOn), everywhere);
  told.length = 0;
  assert.deepEqual(await change(turnButtonOff), []);
  assert.deepEqual(told, ["SELECT_BUTTON_OFF"]);
  assert.deepEqual(await change(turnButtonOn), everywhere);
  // Taken back in Chrome.
  isAllowed = false;
  chrome.permissions.onRemoved.emit();
  await settle();
  assert.deepEqual([...scripts], []);
});

test("the icon opens the side panel of its tab, or the history page where there is none", async () => {
  const { chrome } = await startBackground({});
  const calls = [];
  chrome.tabs.create = async ({ url }) => calls.push(url);
  chrome.runtime.sendMessage = async ({ type, tabId }) => calls.push([type, tabId]);
  let hasPanel = true;
  chrome.sidePanel = {
    setOptions: async ({ tabId, path }) => calls.push([tabId, path]),
    open: ({ tabId }) => {
      calls.push(["open", tabId]);
      return hasPanel ? Promise.resolve() : Promise.reject(new Error());
    }
  };
  chrome.action.onClicked.emit({ id: 7 });
  // Chrome refuses it once anything was awaited.
  assert.deepEqual(calls, [[7, "src/panel/panel.html?tab=7"], ["open", 7]]);
  await settle();
  assert.deepEqual(calls.at(-1), ["ICON_CLICKED", 7]);
  hasPanel = false;
  chrome.action.onClicked.emit({ id: 8 });
  await settle();
  assert.equal(calls.at(-1), "src/history/history.html");
});

test("the side panel lists all checks of its page and no others", async () => {
  const url = "https://a.example/1";
  const on = (runId, page, more) => check(runId, { input: { selectionText: runId, url: page, title: "" }, ...more });
  await startBackground({
    saved: [on("a", `${url}#part`), on("b", "https://b.example/", { pages: [url], startedAt: TODAY + 2 }), on("c", "https://a.example/2"), on("d", "")],
    session: { "check:e": on("e", url, { isPrivate: true }) },
    running: ["e"]
  });
  const { listChecksOn } = await import("../apps/infoverify-chrome-extension/src/modules/history.js");
  const idsOn = async (page, incognito = false) => (await listChecksOn({ url: page, incognito })).map(({ runId }) => runId);
  assert.deepEqual(await idsOn(url), ["b", "a"]);
  assert.deepEqual(await idsOn(url, true), ["e"]);
  assert.deepEqual(await idsOn("chrome-extension://id/src/welcome/welcome.html"), ["d"]);
});

const image = (runId, more = {}) => ({ runId, state: "ready", text: "Read text", input: { url: "https://example.com/", title: "" }, startedAt: 1, ...more });
const card = { tab: { id: 7 }, url: "https://example.com/" };

test("text of an image is checked once the user confirms it, and only once", async () => {
  const { chrome, inputs } = await startBackground({ session: { "image:a": image("a") } });
  assert.deepEqual(inputs, []);
  chrome.runtime.onMessage.emit({ type: "CHECK_IMAGE_TEXT", runId: "a", text: " Corrected text " }, card, () => {});
  chrome.runtime.onMessage.emit({ type: "CHECK_IMAGE_TEXT", runId: "a", text: " Corrected text " }, card, () => {});
  await settle();
  assert.deepEqual(inputs, [{ url: "https://example.com/", title: "", selectionText: "Corrected text", edited: true }]);
  assert.equal(chrome.storage.session.stored["image:a"], undefined);
});

test("text of an image from an incognito window is not saved", async () => {
  const { chrome } = await startBackground({ session: { "image:a": image("a", { isPrivate: true }) } });
  chrome.runtime.onMessage.emit({ type: "CHECK_IMAGE_TEXT", runId: "a", text: "Text" }, card, () => {});
  await settle();
  assert.equal(chrome.storage.session.stored["check:a"].isPrivate, true);
  assert.deepEqual(Object.keys(chrome.storage.local.stored), []);
});

test("an image whose reading was cut off is reported as failed", async () => {
  const { chrome } = await startBackground({ session: { "image:a": image("a", { state: "reading" }), "image:b": image("b", { state: "reading" }) }, running: ["b"] });
  assert.equal(chrome.storage.session.stored["image:a"].state, "failed");
  assert.equal(chrome.storage.session.stored["image:b"].state, "reading");
});

test("after a reload, the marks of the checks of that page come back", async () => {
  const url = "https://news.example/a";
  const done = (runId, more = {}) => check(runId, { state: "done", startedAt: Date.now(), input: { selectionText: runId, url, title: "" }, result: { evidence: [], coverage: { filtered: true, publishers: 0, related: 0, denyingPublishers: 0 } }, ...more });
  const twoDaysAgo = Date.now() - 48 * 60 * 60 * 1000;
  const { chrome } = await startBackground({
    saved: [
      done("a"),
      done("other", { input: { selectionText: "other", url: "https://news.example/b", title: "" } }),
      done("old", { startedAt: twoDaysAgo }),
      done("oldAuto", { startedAt: twoDaysAgo, isAuto: true })
    ],
    session: { "check:secret": done("secret", { isPrivate: true }) }
  });
  const restored = async (tab, change = { status: "complete" }) => {
    let list = null;
    chrome.scripting.executeScript = async ({ args }) => void (list = args?.[0] ?? list);
    chrome.tabs.onUpdated.emit(1, change, { id: 1, incognito: false, ...tab });
    await settle();
    return list && list.map(({ runId }) => runId).sort();
  };
  assert.deepEqual(await restored({ url: `${url}#top` }), ["a", "old"]);
  assert.deepEqual(await restored({ url, incognito: true }), ["secret"]);
  // Chrome does not say the address of a page that the extension has no access to.
  assert.equal(await restored({}), null);
  assert.equal(await restored({ url }, { status: "loading" }), null);
});

const right = (chrome, selectionText, url = "https://a.example/") => {
  chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText }, { id: 1, url, title: "", incognito: false });
  return settle();
};
const finish = (chrome, runId, result = {}) => {
  chrome.runtime.onMessage.emit({ type: "CHECK_UPDATE", runId, change: { state: "done", result: { evidence: [], coverage: { filtered: true, publishers: 0, related: 0, denyingPublishers: 0 }, ...result } } }, {});
  return settle();
};

test("the same text is searched and saved once, and its pages are kept", async () => {
  const { chrome, requests } = await startBackground({});
  await right(chrome, "A text\nof two lines");
  await finish(chrome, requests[0]);
  await right(chrome, "A text of two lines", "https://b.example/");
  assert.equal(requests.length, 1);
  const [saved, ...others] = await listSaved();
  assert.equal(others.length, 0);
  assert.equal(saved.input.selectionText, "A text\nof two lines");
  assert.deepEqual([saved.input.url, saved.pages], ["https://a.example/", ["https://b.example/"]]);
  await right(chrome, "Another text");
  assert.equal(requests.length, 2);
});

test("an ignored text gets no mark any more, until the user checks it again", async () => {
  const { chrome, requests } = await startBackground({});
  await right(chrome, "A text");
  await finish(chrome, requests[0], { coverage: { filtered: true, labeled: true, publishers: 1, related: 1, denyingPublishers: 0 } });
  const marksAfterReload = async () => {
    let list = [];
    chrome.scripting.executeScript = async ({ args }) => void (list = args?.[0] ?? list);
    chrome.tabs.onUpdated.emit(1, { status: "complete" }, { id: 1, incognito: false, url: "https://a.example/" });
    await settle();
    return list.length;
  };
  assert.equal(await marksAfterReload(), 1);
  chrome.runtime.onMessage.emit({ type: "IGNORE_CHECK", runId: requests[0] }, {});
  await settle();
  assert.equal(await marksAfterReload(), 0);
  // The history keeps it.
  assert.equal((await listSaved()).length, 1);
  await right(chrome, "A text");
  assert.deepEqual([requests.length, await marksAfterReload()], [1, 1]);
});

test("texts checked before the models were there are checked again when they are, and shown in the open pages", async () => {
  const done = (runId, coverage, more = {}) => check(runId, { state: "done", startedAt: Date.now(), result: { evidence: [], coverage: { filtered: true, labeled: true, publishers: 1, related: 1, denyingPublishers: 0, ...coverage } }, ...more });
  const missing = { filtered: false, labeled: false, reason: "needsDownload" };
  const { chrome, requests } = await startBackground({ saved: [
    done("complete", {}),
    done("unfiltered", missing),
    done("unlabeled", { labeled: false }),
    done("automatic", missing, { isAuto: true }),
    done("ignored", missing, { isIgnored: true }),
    done("old", missing, { startedAt: Date.now() - 2 * DAY })
  ] });
  chrome.tabs.query = async () => [{ id: 7 }, { id: 8, incognito: true }];
  const told = [];
  chrome.tabs.sendMessage = async (tabId, { type, runId }) => void told.push([tabId, type, runId].join());
  const download = (name, state) => chrome.runtime.onMessage.emit({ type: "MODEL_DOWNLOAD", name, download: { state, percent: 100 } }, {});
  download("news", "running");
  download("imageText", "done");
  await settle();
  assert.deepEqual(requests, []);
  download("news", "done");
  await settle();
  assert.deepEqual(requests.toSorted(), ["unfiltered", "unlabeled"]);
  told.length = 0;
  await finish(chrome, "unfiltered");
  assert.deepEqual(told, ["7,CARD_VIEW,unfiltered"]);
});

test("a failed check is made again", async () => {
  const { chrome, requests } = await startBackground({});
  await right(chrome, "A text");
  await finish(chrome, requests[0], { failed: true });
  await right(chrome, "A text");
  await finish(chrome, requests[0]);
  await right(chrome, "A text");
  assert.equal(requests.length, 2);
  assert.equal((await listSaved()).length, 1);
});

test("the title of the page stays when an automatic check is made again", async () => {
  const done = check("a", { state: "done", isAuto: true, pageTitle: "News", result: { failed: true, summary: "" } });
  const { chrome, requests, inputs } = await startBackground({ saved: [done] });
  chrome.runtime.onMessage.emit({ type: "CHECK_AGAIN", runId: "a" }, {});
  await settle();
  await finish(chrome, requests[0]);
  assert.equal((await listSaved())[0].pageTitle, "News");
  assert.equal(inputs[0].title, "");
});

test("checks of earlier versions get the ids of their texts, the newest of each text stays", async () => {
  const old = (runId, startedAt, input) => check(runId, { state: "done", startedAt: TODAY + startedAt, input: { selectionText: "A text", url: `https://${runId}.example/`, title: "", ...input } });
  const { chrome } = await startBackground({ saved: [old("1", 1), old("2", 2), old("3", 3, { edited: true })] });
  chrome.runtime.onInstalled.emit({ reason: "update" });
  await settle();
  const saved = (await listSaved()).sort((left, right) => left.startedAt - right.startedAt);
  assert.deepEqual(saved.map(({ startedAt }) => startedAt), [TODAY + 2, TODAY + 3]);
  assert.deepEqual(saved[0].pages, ["https://1.example/"]);
});

test("an update removes what Cloud AI left behind, and its texts can be checked again", async () => {
  const cloud = check("t-1", { state: "done", mode: "cloud", result: { mode: "cloud", verdict: "supported", evidence: [{ title: "Reuters" }] } });
  const { chrome, requests } = await startBackground({
    // Where version 0.3.0 had its checks.
    local: { "check:t-1": cloud, "check:t-2": check("t-2", { state: "done", mode: "local", result: { failed: true } }), "pending:p": check("p", { mode: "cloud" }), cloudApiKey: "secret", cloudModel: "gemini" },
    sync: { analysisMode: "cloud", outputLanguage: "es" }
  });
  const removed = [];
  chrome.permissions.remove = async ({ origins }) => removed.push(...origins) > 0;
  chrome.runtime.onInstalled.emit({ reason: "update" });
  await settle();
  const { local, sync } = chrome.storage;
  assert.deepEqual(sync.stored, { outputLanguage: "es" });
  assert.equal("cloudApiKey" in local.stored || "cloudModel" in local.stored, false);
  assert.deepEqual(removed, ["https://generativelanguage.googleapis.com/*"]);
  const saved = await savedById();
  assert.equal(saved["t-1"].result.failed, true);
  assert.equal(saved["t-1"].input.selectionText, "t-1");
  assert.equal(saved["t-2"].mode, "local");
  // One that was waiting is made on this device.
  assert.deepEqual(requests, ["p"]);
});

const settingsPage = { url: "chrome-extension://id/src/options/options.html" };

test("the models that compare articles are downloaded without being asked, those for images are not", async () => {
  const { chrome, models } = await startBackground({});
  chrome.runtime.onStartup.emit();
  await settle();
  assert.deepEqual(models, ["DOWNLOAD_MODEL news"]);
});

test("deleted models stay deleted until the user asks for it", async () => {
  const { chrome, models } = await startBackground({});
  chrome.runtime.onMessage.emit({ type: "REMOVE_MODEL", name: "news" }, settingsPage, () => {});
  await settle();
  chrome.runtime.onStartup.emit();
  chrome.runtime.onInstalled.emit({ reason: "update" });
  chrome.runtime.onMessage.emit({ type: "DOWNLOAD_MISSING_MODELS" }, settingsPage, () => {});
  chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText: "Some text" }, { id: 7, url: "https://example.com/", title: "" });
  await settle();
  assert.deepEqual(models, ["DELETE_MODEL news"]);
  chrome.runtime.onMessage.emit({ type: "ADD_MODEL", name: "news" }, settingsPage, () => {});
  await settle();
  assert.equal(models[1], "DOWNLOAD_MODEL news");
  assert.equal(chrome.storage.local.stored.filterDeleted, false);
});

test("an update removes the settings that are gone, and nothing else", async () => {
  const { chrome } = await startBackground({ sync: { stanceLabels: true, outputLanguage: "es" }, local: { autoSeconds: 9, keepHistory: true } });
  chrome.runtime.onInstalled.emit({ reason: "update" });
  await settle();
  assert.deepEqual(chrome.storage.sync.stored, { outputLanguage: "es" });
  assert.equal("autoSeconds" in chrome.storage.local.stored, false);
  assert.equal(chrome.storage.local.stored.keepHistory, true);
});

test("downloads are shown by model, and one that was cut off as failed", async () => {
  const { chrome } = await startBackground({ session: { modelDownloads: { news: { state: "running", percent: 40 }, imageText: { state: "done", percent: 100 } } } });
  assert.deepEqual(chrome.storage.session.stored.modelDownloads, { news: { state: "failed", percent: 40 }, imageText: { state: "done", percent: 100 } });
});

test("an update moves the checks of version 0.3.0 to the database, and nothing else", async () => {
  const one = check("t-1", { state: "done", startedAt: Date.now(), result: { failed: true } });
  const { chrome } = await startBackground({ local: { "check:t-1": one, keepHistory: false, filterDeleted: true } });
  chrome.runtime.onInstalled.emit({ reason: "update" });
  await settle();
  assert.deepEqual(await listSaved(), [one]);
  assert.deepEqual(chrome.storage.local.stored, { keepHistory: false, filterDeleted: true });
});

test("the newest 1000 checks of each kind are kept", async () => {
  const done = (runId, startedAt, isAuto) => check(runId, { state: "done", startedAt, isAuto, result: { failed: true } });
  const now = Date.now();
  const saved = [true, false].flatMap((isAuto) => Array.from({ length: 1000 }, (_, index) => done(`${isAuto}${index}`, now - 1 - index, isAuto)));
  const { chrome } = await startBackground({ saved, session: { "check:new": check("new", { startedAt: now }) }, running: ["new"] });
  await finish(chrome, "new");
  const kept = await savedById();
  assert.equal(Object.keys(kept).length, 2000);
  assert.deepEqual(["new", "false998", "false999", "true999"].map((runId) => runId in kept), [true, true, false, true]);
});

const aged = (runId, days, more) => check(runId, { state: "done", startedAt: TODAY - days * DAY, result: { failed: true }, ...more });
const pendingOf = ({ runId, input, startedAt }) => ({ [`pending:${runId}`]: { runId, input, startedAt } });

test("checks older than 30 days are deleted, own and automatic ones, also with saving off", async () => {
  for (const keepHistory of [true, false]) {
    const { requests } = await startBackground({
      saved: [aged("new", 29), aged("old", 30), aged("oldAuto", 45, { isAuto: true })],
      local: { keepHistory, ...pendingOf(aged("unfinished", 31)), ...pendingOf(aged("waiting", 1)) }
    });
    assert.deepEqual(Object.keys(await savedById()), ["new"]);
    // One that never finished goes too, and is not started again.
    assert.deepEqual(requests, ["waiting"]);
  }
});

test("the user chooses after how many days, or never", async () => {
  const saved = [aged("1", 1), aged("8", 8), aged("400", 400)];
  for (const [historyDays, kept] of [[7, ["1"]], [90, ["1", "8"]], [0, ["1", "400", "8"]]]) {
    await startBackground({ saved, local: { historyDays } });
    assert.deepEqual(Object.keys(await savedById()).sort(), kept);
  }
});

test("a shorter time counts at once, and open pages lose the marks", async () => {
  const { chrome } = await startBackground({ saved: [aged("a", 10), aged("b", 1)] });
  const told = [];
  chrome.tabs.query = async () => [{ id: 7 }];
  chrome.tabs.sendMessage = async (tabId, { type, runIds }) => told.push([tabId, type, runIds]);
  await chrome.storage.local.set({ historyDays: 7 });
  chrome.storage.onChanged.emit({ historyDays: { newValue: 7 } }, "local");
  await settle();
  assert.deepEqual(Object.keys(await savedById()), ["b"]);
  assert.deepEqual(told, [[7, "CHECKS_GONE", ["a"]]]);
});

test("an old check that is made again is not stopped, and stays", async () => {
  const { chrome } = await startBackground({ saved: [aged("a", 40)], session: { "check:a": check("a", { stage: "news" }) }, running: ["a"] });
  assert.equal(chrome.storage.session.stored["check:a"].state, "loading");
  await finish(chrome, "a");
  assert.equal((await savedById()).a.startedAt, TODAY + 1);
});

test("a check is told which language its text may be in, but not a rare one or an unsure guess", async () => {
  const texts = ["Boeing anunció el lunes despidos en Seattle", "Fifty civilians are killed by shelling in Taiz, Yemen", "Peru declares emergency over Dengue"];
  const { guesses } = await startBackground({ local: Object.fromEntries(texts.map((text, index) => [`pending:${index}`, check(`${index}`, { startedAt: TODAY + index, input: { selectionText: text, url: "", title: "" } })])) });
  assert.deepEqual(guesses, ["es", "", ""]);
});
