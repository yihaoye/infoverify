// ---------- Shows the current check in the panel ----------
// The background script owns the check and keeps it in session storage; the panel
// only renders what is stored there.
import { state } from "./state.js";
import { setProgressStage, skipProgressStage } from "./progress.js";
import {
  updateModePill,
  setLoading,
  resetResultsView,
  renderVerification,
  renderSources,
  renderSearching
} from "./render.js";
import { getPreferredAnalysisMode } from "./settings.js";

export async function hydrateInitialState() {
  const { currentVerification } = await chrome.storage.session.get({ currentVerification: null });
  if (currentVerification) showVerification(currentVerification);
  else updateModePill(await getPreferredAnalysisMode());
}

export function showVerification(verification) {
  const previous = state.currentVerification;
  const isNewRun = previous?.runId !== verification.runId;
  state.currentVerification = verification;

  if (verification.state === "done") {
    if (isNewRun || previous.state !== "done") renderVerification(verification.result);
    return;
  }
  if (isNewRun) {
    setLoading(true, verification.mode, Date.now() - verification.startedAt);
    resetResultsView(verification.mode);
  }
  verification.skippedStages?.forEach(skipProgressStage);
  if (verification.stage) setProgressStage(verification.stage);
  if (verification.sources) renderSources(verification.sources);
  else if (verification.stage === "news") renderSearching();
}

// Re-checks the current selection. Returns false when there is nothing to check.
export async function requestRun() {
  if (!state.currentVerification?.input) return false;
  await chrome.runtime.sendMessage({ type: "RECHECK" });
  return true;
}
