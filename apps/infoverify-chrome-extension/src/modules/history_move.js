// ---------- After an update from a version that saved checks in chrome.storage ----------
// Version 0.3.0 did. Can go once nobody updates from it any more.
import { save } from "./saved_checks.js";

export async function moveSavedChecks() {
  const keys = (await chrome.storage.local.getKeys()).filter((key) => key.startsWith("check:"));
  if (keys.length === 0) return;
  await save(...Object.values(await chrome.storage.local.get(keys)));
  await chrome.storage.local.remove(keys);
}
