// ---------- The offscreen document ----------
// Runs what takes longer than the background script lives (src/offscreen/).

// Checks that this script is still preparing, which the offscreen document does not know yet.
export const starting = new Set();

const OFFSCREEN_PATH = "src/offscreen/offscreen.html";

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

export async function sendToOffscreen(message) {
  await ensureOffscreen();
  const received = await chrome.runtime.sendMessage(message).catch(() => false);
  if (received) return;
  // It closes itself when idle, possibly just now.
  await ensureOffscreen();
  if (!(await chrome.runtime.sendMessage(message))) throw new Error("The background page did not start.");
}
