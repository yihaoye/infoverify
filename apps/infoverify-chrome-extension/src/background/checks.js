// ---------- Starting checks and storing what they find ----------
// The checks run in the offscreen document, one after another. Their state is kept in
// storage (see history.js), because the background script is stopped whenever it is idle.
import { noteFinished } from "../auto/auto_check.js";
import { GOOGLE_NEWS_ORIGIN } from "../modules/constants.js";
import { deleteChecks, deleteChecksBefore, findCheck, keptSince, listChecks, listLiveChecks, noteReadAgain, runIdOf, saveFinished, setLive, setPending } from "../modules/history.js";
import { failedResult, isReusable, isUncompared } from "../modules/outcome.js";
import { getCheckSettings, historyDays, historyEnabled } from "../modules/settings.js";
import { formatError } from "../modules/utils.js";
import { downloadMissingModels } from "./models.js";
import { sendToOffscreen, starting } from "./offscreen.js";
import { inOrder } from "./order.js";
import { markOwnText, markText, markedText, openCardWindow, pageTabOf, tellPages, updateCard } from "./pages.js";

export function requestGoogleNewsPermission() {
  try {
    return chrome.permissions.request({ origins: [GOOGLE_NEWS_ORIGIN] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export async function checkSelection(info, tab, permission) {
  const runId = await runIdOf(info.selectionText, tab.incognito);
  // The welcome page has texts to try. It is not where they come from.
  const isOwnPage = Boolean(info.pageUrl?.startsWith(chrome.runtime.getURL("")));
  const marked = isOwnPage ? markOwnText(tab.id, runId) : markText(tab.id, runId);
  const shown = marked.then(() => (isOwnPage ? null : tab.id), async () => {
    await openCardWindow(runId);
    return null;
  });
  const input = {
    selectionText: info.selectionText.trim(),
    url: isOwnPage ? "" : tab.url || "",
    title: isOwnPage ? "" : tab.title || ""
  };
  if (isReusable(await findCheck(runId))) {
    await reuseCheck(runId, { url: input.url, tabId: await shown.catch(() => null), isAuto: false });
    return;
  }
  // Nothing from an incognito window is kept.
  await startCheck({ runId, input, isPrivate: tab.incognito, shown, permission });
}

// Ignored once the check was deleted.
export function updateCheck(runId, change) {
  return inOrder(async () => {
    const current = (await listLiveChecks()).find((check) => check.runId === runId);
    if (!current) return;
    const next = { ...current, ...change };
    if (next.state === "done") {
      delete next.found;
      const keep = !next.isPrivate && await historyEnabled();
      if (next.isAuto) await noteFinished(next.result);
      await saveFinished(next, keep);
      const translationPending = next.result.coverage?.translationPending;
      if (translationPending) await chrome.storage.session.set({ translationPending });
    } else {
      await setLive(next);
    }
    await updateCard(next);
  });
}

// `pageTitle`: only for the history, when it must not be part of the input.
// `shown` resolves to the tab with the marked text, or to null when the card is elsewhere.
export async function startCheck({ runId, input, isPrivate, isAuto = false, pageTitle, shown, permission, otherTabs = [] }) {
  starting.add(runId);
  const earlier = await findCheck(runId);
  await inOrder(async () => {
    const isBusy = (await listLiveChecks()).some((check) => check.state !== "done" && check.runId !== runId);
    const check = { state: "loading", stage: isBusy ? "waiting" : "prepare", startedAt: Date.now(), runId, input, pages: earlier?.pages || [], pageTitle: pageTitle || earlier?.pageTitle || "", isPrivate, isAuto, otherTabs };
    await setLive(check);
    // Nobody waits for an automatic one after a restart.
    if (!isPrivate && !isAuto && await historyEnabled()) await setPending(check);
  });

  // Picks up a model that is missing, e.g. after a failed download.
  void downloadMissingModels();
  await updateCheck(runId, { tabId: await shown.catch(() => null) });
  await permission;
  await runCheck({ runId, input, isAuto });
}

// The same text again: its check is shown in this tab too, and nothing is searched.
export async function reuseCheck(runId, { url, tabId, isAuto = true }) {
  let check = null;
  await inOrder(async () => {
    check = await noteReadAgain(runId, { url, tabId, isAuto });
  });
  if (check) await updateCard({ ...check, tabId, otherTabs: [] });
}

export function startAutoCheck({ runId, input, pageTitle, tabId }) {
  return startCheck({ runId, input, pageTitle, isPrivate: false, isAuto: true, shown: Promise.resolve(tabId), permission: Promise.resolve() });
}

export async function runCheck({ runId, input, isAuto = false }) {
  starting.add(runId);
  try {
    await sendToOffscreen({ type: "RUN_CHECK", runId, input, isAuto, settings: await getCheckSettings(input, isAuto) });
  } catch (err) {
    await updateCheck(runId, { state: "done", result: failedResult(formatError(err)) });
  } finally {
    starting.delete(runId);
  }
}

// With `text`, checks what the user typed on the card, in the same card and in place
// of the earlier result. Without, checks the text once more.
// Only offered once a check is done, so no late update of the earlier one can arrive.
export async function checkAgain({ runId, text }, sender) {
  const earlier = await findCheck(runId);
  if (earlier?.state !== "done") return;
  const { isPrivate, input } = earlier;
  const selectionText = String(text || "").trim();
  await startCheck({
    runId,
    input: selectionText ? { ...input, original: markedText(earlier), selectionText, edited: true } : input,
    isPrivate,
    shown: Promise.resolve(pageTabOf(sender)),
    permission: Promise.resolve()
  });
}

// Those that the user made while the models were still on their way, now that they are there.
// Not older ones: nobody waits for them. A new user tries a few texts, not many.
const REDO_WITHIN_MS = 24 * 60 * 60 * 1000;
const MAX_REDONE = 10;

export async function redoUncompared() {
  const checks = (await listChecks()).filter(({ state, isAuto, isIgnored, startedAt, result }) => state === "done" && !isAuto && !isIgnored && startedAt > Date.now() - REDO_WITHIN_MS && isUncompared(result));
  const tabs = await chrome.tabs.query({});
  for (const { runId, input, isPrivate = false } of checks.slice(0, MAX_REDONE)) {
    // Saved checks do not say which tab they were made in.
    const otherTabs = tabs.filter(({ incognito }) => Boolean(incognito) === isPrivate).map(({ id }) => id);
    await startCheck({ runId, input, isPrivate, otherTabs, shown: Promise.resolve(null), permission: Promise.resolve() });
  }
}

// Saved checks do not say which tab they were made in, so every tab is told.
async function removeMarks(runIds) {
  const tabs = await chrome.tabs.query({});
  await tellPages({ type: "CHECKS_GONE", runIds }, ...tabs.map((tab) => tab.id));
}

// Needs no timer: Chrome stops this script when it is idle, and starts it with the next page.
export async function removeOldChecks() {
  let gone = [];
  await inOrder(async () => {
    const days = await historyDays();
    if (days === 0) return;
    const live = new Set((await listLiveChecks()).map(({ runId }) => runId));
    // One that is checked again only loses its earlier result.
    gone = (await deleteChecksBefore(keptSince(days))).filter((runId) => !live.has(runId));
  });
  if (gone.length > 0) await removeMarks(gone);
}

export async function removeChecks(runIds) {
  await inOrder(() => deleteChecks(runIds));
  await removeMarks(runIds);
  // Only one that is waiting or running has something to stop.
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (contexts.length > 0) await chrome.runtime.sendMessage({ type: "STOP_CHECKS", runIds }).catch(() => {});
}
