// What happens to checks that are cut off. Chrome and the offscreen document are faked.
import test from "node:test";
import assert from "node:assert/strict";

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
let version = 0;
async function startBackground({ session = {}, local = {}, running = [] }) {
  const requests = [];
  const inputs = [];
  const chrome = {
    runtime: {
      onInstalled: event(), onStartup: event(), onMessage: event(), onConnect: event(),
      getURL: (path) => `chrome-extension://id/${path}`,
      getContexts: async () => [{}],
      sendMessage: async (message) => {
        if (message.type === "LIST_CHECKS") return running;
        if (message.type === "RUN_CHECK") requests.push(message.runId);
        if (message.type === "RUN_CHECK") inputs.push(message.input);
        return true;
      }
    },
    storage: { session: fakeArea(session), local: fakeArea(local), sync: fakeArea({}), onChanged: event() },
    action: { onClicked: event() },
    contextMenus: { onClicked: event(), create() {} },
    permissions: { contains: async () => true, onRemoved: event() },
    tabs: { sendMessage: async () => {}, query: async () => [] },
    scripting: { getRegisteredContentScripts: async () => [], executeScript: async () => [] },
    offscreen: { createDocument: async () => {} }
  };
  globalThis.chrome = chrome;
  version += 1;
  await import(`../apps/infoverify-chrome-extension/src/background.js?${version}`);
  await settle();
  return { chrome, requests, inputs };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const check = (runId, more = {}) => ({ runId, mode: "local", state: "loading", stage: "waiting", startedAt: 1, input: { selectionText: runId, url: "", title: "" }, ...more });

test("checks queued before a restart of the browser go on, in order", async () => {
  const { chrome, requests } = await startBackground({ local: { "pending:b": check("b", { startedAt: 2 }), "pending:a": check("a", { startedAt: 1 }) } });
  assert.deepEqual(requests, ["a", "b"]);
  assert.equal(chrome.storage.session.stored["check:a"].state, "loading");
});

test("checks that still run are left alone", async () => {
  const { requests } = await startBackground({ session: { "check:a": check("a", { stage: "news" }) }, running: ["a"] });
  assert.deepEqual(requests, []);
});

test("checks run again when the offscreen document ends early", async () => {
  const running = ["a", "b"];
  const { chrome, requests } = await startBackground({ session: { "check:a": check("a", { stage: "filtering" }), "check:b": check("b", { startedAt: 2 }) }, running });
  const port = { name: "checks", onDisconnect: event() };
  chrome.runtime.onConnect.emit(port);
  running.length = 0;
  port.onDisconnect.emit();
  await settle();
  assert.deepEqual(requests, ["a", "b"]);
});

test("a check that ends it twice is given up, the waiting one goes on", async () => {
  const { chrome, requests } = await startBackground({ session: { "check:a": check("a", { stage: "filtering", restarts: 1 }), "check:b": check("b", { startedAt: 2 }) } });
  assert.deepEqual(requests, ["b"]);
  assert.equal(chrome.storage.local.stored["check:a"].result.failed, true);
  assert.equal("check:a" in chrome.storage.session.stored, false);
});

test("finishing or deleting a check also removes its pending entry", async () => {
  const { chrome } = await startBackground({
    session: { "check:a": check("a"), "check:b": check("b") },
    local: { "pending:a": check("a"), "pending:b": check("b") },
    running: ["a", "b"]
  });
  chrome.runtime.onMessage.emit({ type: "CHECK_UPDATE", runId: "a", change: { state: "done", result: { mode: "local", failed: true, summary: "" } } }, {});
  chrome.runtime.onMessage.emit({ type: "DELETE_CHECKS", runIds: ["b"] }, {});
  await settle();
  assert.deepEqual(Object.keys(chrome.storage.local.stored), ["check:a"]);
  assert.deepEqual(Object.keys(chrome.storage.session.stored), []);
});

test("a check is remembered for a restart, except in an incognito window", async () => {
  for (const incognito of [false, true]) {
    const { chrome, requests } = await startBackground({});
    chrome.permissions.request = async () => true;
    chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText: "A text" }, { id: 1, url: "https://a.example/", title: "", incognito });
    await settle();
    assert.equal(requests.length, 1);
    assert.equal(Object.keys(chrome.storage.local.stored).some((key) => key.startsWith("pending:")), !incognito);
  }
});

test("the welcome page opens after the installation, not after an update", async () => {
  for (const [reason, count] of [["install", 1], ["update", 0]]) {
    const { chrome } = await startBackground({});
    const opened = [];
    chrome.tabs.create = async ({ url }) => opened.push(url);
    chrome.runtime.onInstalled.emit({ reason });
    await settle();
    assert.equal(opened.length, count);
  }
});

test("a text on the welcome page is marked there, and the page does not count as its source", async () => {
  const { chrome } = await startBackground({});
  const sent = [];
  chrome.permissions.request = async () => true;
  chrome.tabs.sendMessage = async (tabId, message) => sent.push([tabId, message.type]) > 0;
  const url = "chrome-extension://id/src/welcome/welcome.html";
  chrome.contextMenus.onClicked.emit({ menuItemId: "infoverify.verifySelection", selectionText: "A text", pageUrl: url }, { id: 7, url, title: "Welcome" });
  await settle();
  assert.deepEqual(sent, [[7, "MARK_SELECTION"]]);
  const [{ input }] = Object.values(chrome.storage.session.stored);
  assert.deepEqual(input, { selectionText: "A text", url: "", title: "" });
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
