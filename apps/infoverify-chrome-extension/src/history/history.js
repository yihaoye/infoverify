// ---------- History page: every check by website and page, newest first ----------
// Checks in progress are listed too. The result itself is the usual card, in a frame.
import { GOOGLE_NEWS_ORIGIN } from "../modules/constants.js";
import { MAX_SAVED, listChecks, onChecksChange } from "../modules/history.js";
import { outcomeOf } from "../modules/outcome.js";
import { historyDays, historyEnabled } from "../modules/settings.js";
import { safeHref } from "../modules/utils.js";
import { checkItem, copy, element, formatTime, isDone, language } from "./check_item.js";
import { groupBySite } from "./page_groups.js";

const byId = (id) => document.getElementById(id);
const [mainEl, listEl, detailEl, cardEl, clearEl] = ["main", "list", "detail", "card", "clear"].map(byId);

let checks = [];
let selectedId = "";
// The websites whose checks are shown.
const openSites = new Set();

const send = (message) => chrome.runtime.sendMessage(message).catch(() => {});

function listItem(check) {
  const item = checkItem(check, () => select(check.runId));
  item.firstChild.setAttribute("aria-current", String(check.runId === selectedId));
  return item;
}

// What the checks of a website came to, so that it can be seen without opening the group.
function summary(checks) {
  const line = element("span", "outcomes", "");
  const byOutcome = Map.groupBy(checks, (check) => (isDone(check) ? outcomeOf(check.result) : "running"));
  // The same order in every group.
  for (const [outcome, name] of Object.entries({ running: copy.running, ...copy.outcomes })) {
    if (byOutcome.has(outcome)) line.append(element("span", `sign ${outcome}`, `${name} ${byOutcome.get(outcome).length}`));
  }
  return line;
}

function pageItem({ title, checks: onPage }) {
  const item = document.createElement("li");
  if (title) item.append(element("h2", "text", title));
  const list = document.createElement("ul");
  list.append(...onPage.map(listItem));
  item.append(list);
  return item;
}

function siteItem({ site, pages }) {
  const heading = document.createElement("summary");
  heading.dataset.id = site;
  heading.append(
    element("span", "text", site || copy.noPage),
    element("span", "byline", formatTime(pages[0].checks[0].startedAt)),
    summary(pages.flatMap((page) => page.checks))
  );
  const list = document.createElement("ul");
  list.append(...pages.map(pageItem));
  const group = document.createElement("details");
  group.open = openSites.has(site);
  group.addEventListener("toggle", () => (group.open ? openSites.add(site) : openSites.delete(site)));
  group.append(heading, list);
  const item = document.createElement("li");
  item.append(group);
  return item;
}

function render() {
  const selected = checks.find(({ runId }) => runId === selectedId);
  const focusedId = document.activeElement.dataset.id;
  listEl.replaceChildren(...groupBySite(checks).map(siteItem));
  [...listEl.querySelectorAll("[data-id]")].find(({ dataset }) => dataset.id === focusedId)?.focus();
  byId("empty").hidden = checks.length > 0;
  clearEl.hidden = checks.length === 0;
  detailEl.hidden = !selected;
  mainEl.classList.toggle("open", Boolean(selected));
  if (!selected) return;
  byId("open").hidden = safeHref(selected.input.url) === "#";
  byId("again").hidden = !isDone(selected);
  byId("delete").textContent = isDone(selected) ? copy.delete : copy.stop;
}

function select(runId) {
  if (runId !== selectedId) {
    selectedId = runId;
    // Replaced rather than navigated, so that the back button leaves this page.
    if (runId) cardEl.contentWindow.location.replace(`../card/window.html?run=${encodeURIComponent(runId)}`);
  }
  render();
}

async function refresh() {
  const wasEmpty = checks.length === 0;
  checks = await listChecks();
  if (wasEmpty && checks.length > 0) openSites.add(groupBySite(checks)[0].site);
  byId("off").hidden = await historyEnabled();
  byId("kept").textContent = copy.kept(await historyDays(), MAX_SAVED.toLocaleString(language));
  render();
}

// Chrome scrolls to the text and marks it, if it is still on the page.
function linkToText({ url, selectionText, edited }) {
  const href = safeHref(url);
  if (edited) return href;
  const words = selectionText.split(/\n/)[0].trim().split(/\s+/);
  // A long text is given by its two ends. This only finds the place again.
  const parts = words.length > 12 && !selectionText.includes("\n")
    ? [words.slice(0, 5), words.slice(-5)]
    : [words.slice(0, 12)];
  const encode = (part) => encodeURIComponent(part.join(" ")).replace(/-/g, "%2D");
  return `${href}${href.includes("#") ? "" : "#"}:~:text=${parts.map(encode).join(",")}`;
}

// ---------- Buttons ----------
const selectedCheck = () => checks.find(({ runId }) => runId === selectedId);

byId("settings").addEventListener("click", () => void chrome.runtime.openOptionsPage());
byId("back").addEventListener("click", () => select(""));
byId("open").addEventListener("click", () => window.open(linkToText(selectedCheck().input), "_blank", "noreferrer"));

byId("again").addEventListener("click", async () => {
  const { runId } = selectedCheck();
  // Only asks if the user took the access back in Chrome's settings, and only in direct
  // response to the click.
  await chrome.permissions.request({ origins: [GOOGLE_NEWS_ORIGIN] }).catch(() => false);
  await send({ type: "CHECK_AGAIN", runId });
});

byId("delete").addEventListener("click", () => {
  void send({ type: "DELETE_CHECKS", runIds: [selectedId] });
  select("");
});

// Asks a second time in place, since this cannot be undone.
let confirmTimer = 0;
function askToClear(asking) {
  window.clearTimeout(confirmTimer);
  clearEl.textContent = asking ? copy.clearConfirm : copy.clear;
  confirmTimer = asking ? window.setTimeout(() => askToClear(false), 4000) : 0;
}
clearEl.addEventListener("click", () => {
  if (!confirmTimer) return askToClear(true);
  askToClear(false);
  void send({ type: "DELETE_CHECKS", runIds: checks.map(({ runId }) => runId) });
  select("");
});

// ---------- Start ----------
document.documentElement.lang = language;
document.title = `${copy.heading} · InfoVerify`;
for (const id of ["heading", "settings", "empty", "off", "back", "open", "again", "delete", "clear"]) byId(id).textContent = copy[id];
cardEl.title = copy.details;

onChecksChange(() => void refresh());
chrome.storage.onChanged.addListener((changes) => {
  if (changes.keepHistory || changes.historyDays) void refresh();
});
await refresh();
