// ---------- Chrome built-in local AI availability and session lifecycle ----------
import { getPreferredOutputLanguage, resolveModelOutputLanguage } from "./language.js";

// The model accepts English input; output language is hinted from the user's
// preference. English output is always declared too, because the same session
// first writes the English Google News query. These hints select the same
// underlying model, so a download triggered for one language combination
// satisfies the others too.
function modelCapabilities(modelOutputLanguage) {
  return {
    expectedInputs: [{ type: "text", languages: ["en"] }],
    expectedOutputs: [{ type: "text", languages: [...new Set(["en", modelOutputLanguage])] }]
  };
}

export async function getPreferredModelLanguage() {
  return resolveModelOutputLanguage(await getPreferredOutputLanguage());
}

// Returns "available" | "downloadable" | "downloading" | "unavailable".
export async function getModelAvailability() {
  const api = globalThis.LanguageModel;
  if (!api) return "unavailable";
  try {
    return await api.availability(modelCapabilities(await getPreferredModelLanguage()));
  } catch {
    return "unavailable";
  }
}

// Thrown when no session can be created. `localAiState` tells the UI why:
// "unsupported" | "needsDownload" | "downloading".
function localAiNotReady(localAiState, message) {
  return Object.assign(new Error(message), { localAiState });
}

// Creates a ready-to-use local AI session. Never starts the model download:
// that takes minutes, and an analysis run can return rule-based results right
// away instead of waiting for it.
export async function createLanguageModelSession(modelOutputLanguage, signal) {
  const api = globalThis.LanguageModel;
  if (!api) throw localAiNotReady("unsupported", "Chrome built-in AI is not available in this browser.");

  const capabilities = modelCapabilities(modelOutputLanguage);
  const availability = await api.availability(capabilities);
  if (availability === "unavailable") {
    throw localAiNotReady("unsupported", "Chrome built-in AI is unavailable on this device.");
  }
  if (availability === "downloading") {
    throw localAiNotReady("downloading", "The local AI model is still downloading.");
  }
  if (availability !== "available") {
    throw localAiNotReady("needsDownload", "The local AI model has not been downloaded.");
  }
  return await api.create({ ...capabilities, signal });
}

// Runs (or joins) the one-time model download. Chrome only allows this in
// response to a user gesture, so call it from a click handler. `onProgress`
// receives an integer percentage (0–100). The session is only used to drive the
// download, so it is released afterwards; the next analysis run creates its own.
export async function downloadModel({ onProgress } = {}) {
  const api = globalThis.LanguageModel;
  if (!api) throw localAiNotReady("unsupported", "Chrome built-in AI is not available in this browser.");

  const session = await api.create({
    ...modelCapabilities(await getPreferredModelLanguage()),
    monitor: (monitor) => {
      monitor.addEventListener("downloadprogress", (event) => {
        onProgress?.(Math.round((Number(event.loaded) || 0) * 100));
      });
    }
  });
  session.destroy?.();
}
