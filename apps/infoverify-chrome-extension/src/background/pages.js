// ---------- Marks and cards in the pages ----------
// Needs no access to websites: the right-click grants it for this page only.
import { buildCardView, buildMark } from "../card/card_view.js";
import { listChecksOn } from "../modules/history.js";
import { getPreferredOutputLanguage } from "../modules/language.js";
import { isCurrent } from "../modules/outcome.js";
import { isFilterDeleted } from "../modules/settings.js";

// Needs no access to websites: the right-click grants it for this page only.
// Fails on Chrome's own pages and the Web Store, where no extension may draw.
export async function markText(tabId, runId) {
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["src/card/card.js", "src/page/marks.js"], injectImmediately: true });
  await chrome.scripting.executeScript({ target, func: (id) => globalThis.infoverifyMarks.start(id), args: [runId], injectImmediately: true });
}

// Chrome injects nothing into the extension's own pages. The welcome page has the scripts
// already; the others do not answer.
export async function markOwnText(tabId, runId) {
  if (!(await chrome.tabs.sendMessage(tabId, { type: "MARK_SELECTION", runId }))) throw new Error("This page has no marks.");
}

// The text that was selected, also when the user then had another one checked.
export const markedText = ({ input }) => input.original || (input.edited ? "" : input.selectionText);

const storedMark = (check, language) => ({ runId: check.runId, text: markedText(check), isAuto: Boolean(check.isAuto), view: buildMark(check, language) });

// Puts the marks of earlier checks back on their texts. A text from an image is not on the page.
export async function restoreMarks(tab) {
  if (!/^https?:/.test(tab.url)) return;
  const checks = (await listChecksOn(tab)).filter((check) => markedText(check) && isCurrent(check));
  if (checks.length === 0) return;
  const language = await getPreferredOutputLanguage();
  const marks = checks.map((check) => storedMark(check, language));
  const target = { tabId: tab.id };
  try {
    await chrome.scripting.executeScript({ target, files: ["src/card/card.js", "src/page/marks.js"] });
    await chrome.scripting.executeScript({ target, func: (list) => globalThis.infoverifyMarks.restore(list), args: [marks] });
  } catch {
    // The tab went on to another page, or Chrome does not allow it here.
  }
}

// Scrolls to the text of a check and opens its card there. Resolves to false when the text is
// not on the page, or when nothing can be drawn on it.
export async function showOnPage(tabId, check) {
  const mark = storedMark(check, await getPreferredOutputLanguage());
  // The welcome page has the scripts already, and Chrome injects nothing there.
  await chrome.scripting.executeScript({ target: { tabId }, files: ["src/card/card.js", "src/page/marks.js"], injectImmediately: true }).catch(() => {});
  return Boolean(await chrome.tabs.sendMessage(tabId, { type: "SHOW_CHECK", mark }, { frameId: 0 }).catch(() => false));
}

export async function openCardWindow(runId) {
  await chrome.windows.create({ url: `src/card/window.html?run=${runId}`, type: "popup", width: 400, height: 560 });
}

// null for the history page and the small window.
export function pageTabOf(sender) {
  return sender.url?.startsWith(chrome.runtime.getURL("")) ? null : sender.tab?.id ?? null;
}

// `tabIds` are the tabs with the marked text, or null. The small window and the history
// page hear every message and pick theirs. Either fails when nobody listens.
export function tellPages(message, ...tabIds) {
  return Promise.all([
    chrome.runtime.sendMessage(message).catch(() => {}),
    ...tabIds.filter((id) => id != null).map((id) => chrome.tabs.sendMessage(id, message, { frameId: 0 }).catch(() => {}))
  ]);
}

export async function updateCard(check) {
  const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
  const language = await getPreferredOutputLanguage();
  const view = buildCardView(check, language, await isFilterDeleted() ? "deleted" : modelDownloads.news?.state);
  await tellPages({ type: "CARD_VIEW", runId: check.runId, view, mark: buildMark(check, language) }, check.tabId, ...(check.otherTabs || []));
}
