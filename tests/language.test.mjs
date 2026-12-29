// Chrome's translation: what a click in Settings gets ready.
import test from "node:test";
import assert from "node:assert/strict";
import { downloadTranslation, translationAvailability } from "../apps/infoverify-chrome-extension/src/modules/language.js";

// Like Chrome 159: a click allows one new direction, and only the ones allowed are available.
function fakeChrome(t) {
  let clicked = false;
  const allowed = new Set();
  const pair = ({ sourceLanguage, targetLanguage }) => `${sourceLanguage}>${targetLanguage}`;
  globalThis.LanguageDetector = { availability: async () => "available", create: async () => ({ destroy() {} }) };
  globalThis.Translator = {
    availability: async (options) => allowed.has(pair(options)) ? "available" : "downloadable",
    create: async (options) => {
      if (!allowed.has(pair(options)) && !clicked) throw new DOMException("Requires a user gesture", "NotAllowedError");
      clicked = false;
      allowed.add(pair(options));
      return { destroy() {} };
    }
  };
  t.after(() => { delete globalThis.LanguageDetector; delete globalThis.Translator; });
  return (action) => { clicked = true; return action(); };
}

test("each direction is ready after its own click", async (t) => {
  const click = fakeChrome(t);
  await click(() => downloadTranslation("zh", "en", () => {}));
  assert.equal(await translationAvailability("zh", "en"), "available");
  assert.equal(await translationAvailability("en", "zh"), "downloadable");
  await click(() => downloadTranslation("en", "zh", () => {}));
  assert.equal(await translationAvailability("en", "zh"), "available");
});

test("a download that Chrome refuses is reported", async (t) => {
  fakeChrome(t);
  await assert.rejects(downloadTranslation("en", "zh", () => {}), { name: "NotAllowedError" });
});
