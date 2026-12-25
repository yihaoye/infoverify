// ---------- Error logging ----------
import { DEBUG_PREFIX } from "./constants.js";

export function reportError(stage, error, context = {}) {
  const message = error?.message || String(error || "Unknown error");
  console.error(`${DEBUG_PREFIX} ${stage}`, {
    message,
    stack: error?.stack || "",
    context,
    error
  });
}
