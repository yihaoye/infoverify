// ---------- After an update from a version with Cloud AI ----------
// Versions up to 0.3.0 could send texts to Gemini with a key of the user. What they left
// behind is removed. Can go once nobody updates from such a version any more.
import { listSavedChecks, replaceSavedCheck } from "./history.js";
import { failedResult } from "./outcome.js";

const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com/*";

export async function removeCloudMode() {
  await chrome.storage.local.remove(["cloudApiKey", "cloudModel"]);
  await chrome.storage.sync.remove("analysisMode");
  await chrome.permissions.remove({ origins: [GEMINI_ORIGIN] }).catch(() => false);
  // The text and its page stay in the history, where it can be checked again.
  for (const { mode, ...check } of await listSavedChecks()) {
    if (mode === "cloud") await replaceSavedCheck({ ...check, result: failedResult("This was checked with Cloud AI, which InfoVerify no longer has. You can check it again.") });
  }
}
