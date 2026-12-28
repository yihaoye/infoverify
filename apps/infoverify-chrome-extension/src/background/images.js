// ---------- Text in images ----------
// Only on request, never for automatic checks. The user confirms the text that was read,
// and that text is then checked like any other.
import { CARD_SCRIPTS } from "../modules/constants.js";
import { getPreferredOutputLanguage } from "../modules/language.js";
import { findImage, listImages, removeImage, setImage } from "../ocr/image_store.js";
import { buildImageView } from "../ocr/image_view.js";
import { startCheck } from "./checks.js";
import { sendToOffscreen, starting } from "./offscreen.js";
import { inOrder } from "./order.js";
import { openCardWindow, pageTabOf, tellPages } from "./pages.js";

export async function startImage(info, tab) {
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
  await chrome.scripting.executeScript({ target, files: CARD_SCRIPTS, injectImmediately: true });
  await chrome.scripting.executeScript({
    target,
    func: (id, url) => globalThis.infoverifyCard.open({ runId: id, near: url && globalThis.infoverifyImage.find(url) }),
    args: [runId, frameId ? "" : srcUrl],
    injectImmediately: true
  });
}

export async function showImage(image) {
  await tellPages({ type: "CARD_VIEW", runId: image.runId, view: buildImageView(image, await getPreferredOutputLanguage()) }, image.tabId);
}

export function updateImage(runId, change) {
  return inOrder(async () => {
    const image = await findImage(runId);
    if (!image) return;
    const next = { ...image, ...change };
    await setImage(next);
    await showImage(next);
  });
}

export async function checkImageText({ runId, text }, sender) {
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

export async function failLostImages(known) {
  const lost = (await listImages()).filter(({ runId, state }) => state === "reading" && !known.includes(runId) && !starting.has(runId));
  for (const { runId } of lost) await updateImage(runId, { state: "failed", failure: "read" });
}
