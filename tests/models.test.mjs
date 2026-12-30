// Downloading and deleting models. The network and Chrome's cache are faked.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { filesOf } from "../apps/infoverify-chrome-extension/src/modules/model_files.js";
import { fetchModel, listDownloads, removeModel } from "../apps/infoverify-chrome-extension/src/offscreen/model_jobs.js";
import { buildCardView } from "../apps/infoverify-chrome-extension/src/card/card_view.js";

let stored;
let requests;
let states;
// Lets the test decide when a file arrives.
let arrive;

beforeEach(() => {
  stored = new Set();
  requests = [];
  states = [];
  arrive = [];
  globalThis.caches = { open: async () => ({
    match: async (url) => (stored.has(url) ? {} : undefined),
    put: async (url, response) => {
      for await (const chunk of response.body) void chunk;
      stored.add(url);
    },
    delete: async (url) => stored.delete(url)
  }) };
  globalThis.chrome = { runtime: { sendMessage: async ({ name, download }) => void states.push(`${name} ${download.state}`) } };
  globalThis.fetch = (url, { signal }) => {
    requests.push(url);
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
      const { bytes } = Object.values(["news", "imageText"].flatMap(filesOf)).find((file) => file.url === url);
      // A body that only claims its size.
      const chunk = { byteLength: bytes };
      const body = { pipeThrough: ({ readable, writable }) => {
        const writer = writable.getWriter();
        void writer.write(chunk).then(() => writer.close()).catch(() => {});
        return readable.pipeThrough(new TransformStream({ transform: (_, controller) => controller.enqueue(new Uint8Array(1)) }));
      } };
      arrive.push(() => resolve({ ok: true, body }));
    });
  };
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
async function arriveAll() {
  await settle();
  while (arrive.length > 0) {
    arrive.shift()();
    await settle();
  }
}

test("two that need the same model share its download", async () => {
  const both = Promise.all([fetchModel("imageText"), fetchModel("imageText")]);
  await arriveAll();
  await both;
  assert.equal(requests.length, filesOf("imageText").length);
  assert.equal(stored.size, filesOf("imageText").length);
  assert.equal(states.at(-1), "imageText done");
  assert.deepEqual(listDownloads(), []);
});

test("a cancelled download leaves nothing, and can start again", async () => {
  const first = fetchModel("news");
  await settle();
  arrive.shift()();
  await settle();
  assert.equal(stored.size, 1);
  const removed = removeModel("news");
  const second = fetchModel("news");
  await assert.rejects(first);
  await removed;
  assert.equal(stored.size, 0);
  assert.ok(!states.includes("news failed"));
  await arriveAll();
  await second;
  assert.equal(stored.size, filesOf("news").length);
  assert.equal(states.at(-1), "news done");
});

test("a failed download says so and can be tried again", async () => {
  const works = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(fetchModel("news"));
  assert.equal(states.at(-1), "news failed");
  globalThis.fetch = works;
  const again = fetchModel("news");
  await arriveAll();
  await again;
  assert.equal(states.at(-1), "news done");
});

test("the part that filters comes first, so that checks can use it early", () => {
  const isFilter = ({ url }) => url.includes("reranker");
  const files = filesOf("news").map(isFilter);
  assert.deepEqual(files, files.toSorted((left, right) => right - left));
  assert.ok(files.includes(true) && files.includes(false));
});

test("the card says why the articles are not filtered", () => {
  const coverage = { related: 3, publishers: 3, filtered: false, labeled: false, reason: "needsDownload", translationPending: "" };
  const check = { runId: "a", state: "done", input: { selectionText: "a" }, result: { evidence: [], coverage } };
  const view = (state) => buildCardView(check, "en", state);
  assert.match(view("running").notes[0], /still downloading/);
  assert.match(view("failed").notes[0], /could not be downloaded/);
  assert.match(view("deleted").notes[0], /is not downloaded/);
  assert.deepEqual(view("deleted").action, { label: "Open Settings", type: "OPEN_SETTINGS" });
  // Nothing was compared, so nothing is said about a score.
  assert.equal(view("running").score, null);
});
