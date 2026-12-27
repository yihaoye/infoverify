// ---------- History page: every check, newest first ----------
// Checks in progress are listed too. The result itself is the usual card, in a frame.
import { GOOGLE_NEWS_ORIGIN } from "../modules/constants.js";
import { isCheckKey, listChecks } from "../modules/history.js";
import { getPreferredOutputLanguage } from "../modules/language.js";
import { outcomeOf } from "../modules/outcome.js";
import { historyEnabled } from "../modules/settings.js";
import { normalizeHostname, safeHref } from "../modules/utils.js";
import { HISTORY_COPY } from "./history_copy.js";

const byId = (id) => document.getElementById(id);
const [mainEl, listEl, detailEl, cardEl, clearEl] = ["main", "list", "detail", "card", "clear"].map(byId);

const language = await getPreferredOutputLanguage();
const copy = HISTORY_COPY[language];
const times = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });

let checks = [];
let selectedId = "";

const send = (message) => chrome.runtime.sendMessage(message).catch(() => {});
const isDone = (check) => check?.state === "done";

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function describeState({ state, stage, result }) {
  if (state !== "done") return { text: stage === "waiting" ? copy.waiting : copy.running };
  if (result.failed) return { text: copy.failed };
  const publishers = result.coverage?.publishers ?? result.evidence.length;
  return { text: copy.publishers(publishers), isCount: true };
}

function listItem(check) {
  const { runId, input, result, startedAt } = check;
  const { text, isCount } = describeState(check);
  const button = element("button", "", "");
  button.type = "button";
  // The same colours as on the page.
  button.className = isDone(check) ? outcomeOf(result) : "";
  button.setAttribute("aria-current", String(runId === selectedId));
  // The sentence that was checked says more than the start of a long selection.
  button.append(
    element("span", "text", result?.checked || input.selectionText),
    element("span", isCount ? "value" : "value none", text),
    element("span", "byline", [copy.outcomes[button.className], normalizeHostname(input.url), times.format(startedAt)].filter(Boolean).join(" · "))
  );
  button.addEventListener("click", () => select(runId));
  const item = document.createElement("li");
  item.append(button);
  return item;
}

function render() {
  const selected = checks.find(({ runId }) => runId === selectedId);
  const focusedIndex = [...listEl.children].findIndex((item) => item.contains(document.activeElement));
  listEl.replaceChildren(...checks.map(listItem));
  listEl.children[focusedIndex]?.firstChild.focus();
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
  checks = await listChecks();
  byId("off").hidden = await historyEnabled();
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
  const newRunId = crypto.randomUUID();
  await send({ type: "CHECK_AGAIN", runId, newRunId });
  select(newRunId);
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

chrome.storage.onChanged.addListener((changes) => {
  if (changes.keepHistory || Object.keys(changes).some(isCheckKey)) void refresh();
});
await refresh();
