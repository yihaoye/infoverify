// ---------- Reading images, in the offscreen document ----------
import { reportError } from "../modules/logging.js";
import { askWorker, isModelReady, stopWorker } from "../modules/local_models.js";
import { fetchModel } from "../offscreen/model_jobs.js";

const MAX_READ_MS = 90 * 1000;

const inWork = new Set();
export const listImagesInWork = () => [...inWork];

// One after another, since they share the models.
let jobs = Promise.resolve();

// `image`: { dataUrl, crop, isPart }. `crop` is the part to read, or null for all.
export function readImageText({ runId, image }) {
  inWork.add(runId);
  jobs = jobs.then(async () => {
    const onUpdate = (change) => chrome.runtime.sendMessage({ type: "IMAGE_UPDATE", runId, change }).catch(() => {});
    let failure = "download";
    try {
      if (!(await isModelReady("imageText"))) {
        onUpdate({ stage: "download", percent: 0 });
        await fetchModel("imageText", (percent) => onUpdate({ stage: "download", percent }));
      }
      failure = "read";
      onUpdate({ stage: "reading" });
      onUpdate({ state: "ready", text: await read(image) });
    } catch (err) {
      reportError("image", err);
      onUpdate({ state: "failed", failure });
    } finally {
      inWork.delete(runId);
    }
  });
  return jobs;
}

// `x`, `y`, `width` and `height` are measured on a page `viewWidth` wide. The picture of it
// has more pixels on sharp screens and zoomed pages.
async function cutOut(blob, { x, y, width, height, viewWidth }) {
  const page = await createImageBitmap(blob);
  const scale = page.width / viewWidth;
  const part = await createImageBitmap(page, ...[x, y, width, height].map((value) => Math.round(value * scale)));
  page.close();
  return part;
}

async function read({ dataUrl, crop, isPart }) {
  const blob = await (await fetch(dataUrl)).blob();
  const image = await (crop ? cutOut(blob, crop) : createImageBitmap(blob));
  const signal = AbortSignal.timeout(MAX_READ_MS);
  // One that hangs would hold up the next image too.
  const stop = () => stopWorker("imageText", signal.reason);
  signal.addEventListener("abort", stop);
  try {
    return await askWorker("imageText", { image, isPart }, signal);
  } finally {
    signal.removeEventListener("abort", stop);
    image.close();
  }
}
