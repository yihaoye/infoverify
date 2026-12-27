// ---------- Cards that were just opened ----------
import { findCheck } from "../modules/history.js";
import { findImage } from "../ocr/image_store.js";
import { showImage } from "./images.js";
import { pageTabOf, tellPages, updateCard } from "./pages.js";

// In the page of `sender` or in one of our own.
export async function showStoredCheck(runId, sender) {
  const check = await findCheck(runId);
  const tabId = pageTabOf(sender);
  const image = check ? null : await findImage(runId);
  if (check) await updateCard({ ...check, tabId, otherTabs: [] });
  else if (image) await showImage({ ...image, tabId });
  else await tellPages({ type: "CHECKS_GONE", runIds: [runId] }, tabId);
}
