// ---------- Side panel: the checks of the page in this tab ----------
// A list to find them on the page. The result is the card next to the text; it is shown here
// only when the text is not on the page.
import { showOnPage } from "../background/pages.js";
import { checkItem, copy, language } from "../history/check_item.js";
import { listChecksOn, onChecksChange } from "../modules/history.js";
import { isButtonOn, onButtonChange } from "../select/select_access.js";
import { PANEL_COPY } from "./panel_copy.js";
import { showSwitches } from "./switches.js";

const byId = (id) => document.getElementById(id);
const [listEl, noteEl, detailEl, cardEl] = ["list", "note", "detail", "card"].map(byId);
const tabId = Number(new URLSearchParams(location.search).get("tab"));
const texts = PANEL_COPY[language];

// Whether the page is still the one on which the icon was clicked.
let isClickedPage = true;
let selectedId = "";
let latest = 0;

async function noteFor(url, checks) {
  if (!url) return isClickedPage ? texts.noAddress : texts.otherPage;
  if (checks.length > 0) return "";
  return await isButtonOn() ? texts.emptyWithButton : texts.empty;
}

async function refresh() {
  latest += 1;
  const turn = latest;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const checks = tab?.url ? await listChecksOn(tab) : [];
  const note = await noteFor(tab?.url, checks);
  // The tab may show another page by now.
  if (turn !== latest) return;
  if (!checks.some(({ runId }) => runId === selectedId)) selectedId = "";
  const focusedId = document.activeElement.dataset.id;
  listEl.replaceChildren(...checks.map((check) => checkItem(check, select, true)));
  [...listEl.querySelectorAll("button")].find(({ dataset }) => dataset.id === focusedId)?.focus();
  noteEl.textContent = note;
  void showSwitches({ url: tab?.url || "", tabId }, texts);
  render();
}

function render() {
  noteEl.hidden = !noteEl.textContent;
  listEl.hidden = Boolean(selectedId || noteEl.textContent);
  detailEl.hidden = !selectedId;
}

async function select(check) {
  if (await showOnPage(tabId, check)) return;
  selectedId = check.runId;
  cardEl.contentWindow.location.replace(`../card/window.html?run=${encodeURIComponent(selectedId)}`);
  render();
}

document.documentElement.lang = language;
byId("heading").textContent = texts.heading;
byId("all").textContent = texts.all;
byId("notFound").textContent = texts.notFound;
byId("back").textContent = copy.back;
cardEl.title = copy.details;

byId("all").addEventListener("click", () => void chrome.tabs.create({ url: "src/history/history.html" }));
byId("back").addEventListener("click", () => {
  selectedId = "";
  render();
});

chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (id !== tabId) return;
  if (!tab.url) isClickedPage = false;
  void refresh();
});
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "ICON_CLICKED" || message.tabId !== tabId) return;
  isClickedPage = true;
  void refresh();
});
onChecksChange(() => void refresh());
onButtonChange(() => void refresh());
await refresh();
