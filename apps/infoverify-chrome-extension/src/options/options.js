// ---------- Settings page ----------
import { getPreferredOutputLanguage } from "../modules/language.js";
import { historyEnabled, isFilterDeleted, isGoogleNewsOn, setGoogleNews } from "../modules/settings.js";
import { showAutoSettings } from "../auto/auto_settings.js";
import { getSites } from "../auto/sites.js";
import { isButtonOn, onButtonChange, turnButtonOff, turnButtonOn } from "../select/select_access.js";
import { SELECT_COPY } from "../select/select_copy.js";
import { showHistoryAge } from "./history_age.js";
import { showModels } from "./models.js";
import { showTranslations } from "./translations.js";
import { OPTIONS_COPY } from "./options_copy.js";

const byId = (id) => document.getElementById(id);
const [languageEl, historyEl, savedEl] = ["outputLanguage", "keepHistory", "saved"].map(byId);

const language = await getPreferredOutputLanguage();
const copy = OPTIONS_COPY[language];

let savedTimer = 0;
function showSaved() {
  savedEl.textContent = copy.saved;
  savedEl.classList.add("shown");
  window.clearTimeout(savedTimer);
  savedTimer = window.setTimeout(() => {
    savedEl.classList.remove("shown");
    savedEl.textContent = "";
  }, 1500);
}

// Automatic checks need the article filter.
async function showAutoPaused() {
  const sites = await getSites();
  byId("autoPaused").textContent = copy.autoPaused;
  byId("autoPaused").hidden = sites.length === 0 || !(await isFilterDeleted());
}

document.documentElement.lang = language;
document.title = `${copy.heading} · InfoVerify`;
for (const node of document.querySelectorAll("[data-text]")) node.textContent = copy[node.dataset.text];

// ---------- Sections ----------
// The address says which one is shown, so that other pages can link to it.
function showSection() {
  const links = [...document.querySelectorAll("#sections a")];
  const current = links.find(({ hash }) => hash === location.hash) ?? links[0];
  for (const link of links) {
    byId(link.hash.slice(1)).hidden = link !== current;
    if (link === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("hashchange", showSection);
showSection();

// ---------- What is stored ----------
const { outputLanguage } = await chrome.storage.sync.get({ outputLanguage: "auto" });
languageEl.value = outputLanguage;
historyEl.checked = await historyEnabled();

languageEl.addEventListener("change", async () => {
  await chrome.storage.sync.set({ outputLanguage: languageEl.value });
  // This page is in that language too.
  location.reload();
});
historyEl.addEventListener("change", async () => {
  await chrome.storage.local.set({ keepHistory: historyEl.checked });
  showSaved();
});
const googleNewsEl = byId("googleNews");
googleNewsEl.checked = await isGoogleNewsOn();
googleNewsEl.addEventListener("change", async () => {
  await setGoogleNews(googleNewsEl.checked);
  // Chrome's prompt can be declined.
  googleNewsEl.checked = await isGoogleNewsOn();
});
// ---------- The button next to selected text ----------
const selectEl = byId("selectButton");
const { heading, about, access, keepsAccess } = SELECT_COPY[language];
byId("selectHeading").textContent = heading;
async function showSelectButton() {
  selectEl.checked = await isButtonOn();
  byId("selectAbout").textContent = `${about} ${selectEl.checked ? keepsAccess : access}`;
}
selectEl.addEventListener("change", async () => {
  await (selectEl.checked ? turnButtonOn() : turnButtonOff());
  // Chrome's prompt can be declined.
  await showSelectButton();
});
onButtonChange(showSelectButton);

chrome.storage.onChanged.addListener((changes) => {
  if (changes.filterDeleted || changes.autoSites) void showAutoPaused();
});

await Promise.all([
  showSelectButton(),
  showHistoryAge({ container: byId("historyAge"), copy: copy.historyAge, language, onSaved: showSaved }),
  showModels({ container: byId("modelRows"), totalEl: byId("modelTotal"), copy: copy.model, language }),
  showTranslations({ section: byId("translation"), container: byId("translations"), copy: copy.languagePack, language }),
  showAutoPaused(),
  showAutoSettings(byId("autoSettings"), language).then((heading) => {
    byId("autoHeading").textContent = heading;
  })
]);
// Tries again what failed. Does nothing when no model is missing.
chrome.runtime.sendMessage({ type: "DOWNLOAD_MISSING_MODELS" }).catch(() => {});
