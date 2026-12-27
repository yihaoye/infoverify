// ---------- Checks that were cut off ----------
// By a restart of the browser, or because the offscreen document ended early.
import { listLiveChecks, listPending, setLive } from "../modules/history.js";
import { failedResult } from "../modules/outcome.js";
import { formatError } from "../modules/utils.js";
import { runCheck, updateCheck } from "./checks.js";
import { failLostImages } from "./images.js";
import { failLostDownloads } from "./models.js";
import { starting } from "./offscreen.js";
import { inOrder } from "./order.js";

// By a restart of the browser, or because the offscreen document ended early.
// One that ends it again and again is given up, so that it does not hold up the others.
const MAX_RESTARTS = 1;

export async function resumeLostChecks() {
  const known = await chrome.runtime.sendMessage({ type: "LIST_CHECKS" }).catch(() => null) || [];
  await failLostImages(known);
  await failLostDownloads();
  const lost = [];
  await inOrder(async () => {
    const live = await listLiveChecks();
    const liveIds = new Set(live.map(({ runId }) => runId));
    const beforeRestart = (await listPending()).filter(({ runId }) => !liveIds.has(runId));
    const isLost = ({ runId, state }) => state !== "done" && !known.includes(runId) && !starting.has(runId);
    const cutOff = [...beforeRestart, ...live.sort((left, right) => left.startedAt - right.startedAt)].filter(isLost);
    for (const check of cutOff) {
      // Those that were only waiting did not cause it.
      const wasRunning = check.stage && check.stage !== "waiting";
      const next = { ...check, state: "loading", stage: "waiting", restarts: (check.restarts || 0) + (wasRunning ? 1 : 0) };
      await setLive(next);
      starting.add(check.runId);
      lost.push(next);
    }
  });
  for (const check of lost) {
    if (check.restarts <= MAX_RESTARTS) {
      await runCheck(check);
      continue;
    }
    starting.delete(check.runId);
    await updateCheck(check.runId, { state: "done", result: failedResult(formatError("The check ended unexpectedly.")) });
  }
}
