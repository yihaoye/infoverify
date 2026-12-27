// ---------- Chrome's translation, on the Settings page ----------
// Chrome keeps the languages. An extension can have one downloaded, but not delete it.
import { downloadTranslation, getPreferredOutputLanguage, translationAvailability } from "../modules/language.js";
import { element } from "./element.js";

// Chrome's translator knows "zh" and "zh-Hant"; other regional variants are dropped.
function translatorLanguage(tag) {
  const { language, script } = new Intl.Locale(tag).maximize();
  return language === "zh" && script === "Hant" ? "zh-Hant" : language;
}

// Languages the user reads, and the one the last check could not translate.
async function neededLanguages() {
  const { translationPending } = await chrome.storage.session.get({ translationPending: "" });
  const tags = [translationPending, await getPreferredOutputLanguage(), ...navigator.languages];
  return [...new Set(tags.filter(Boolean).map(translatorLanguage))].filter((language) => language !== "en");
}

async function translationRow(language, name, copy) {
  const stateEl = element("p", { className: "state", role: "status" });
  const button = element("button", { type: "button", textContent: copy.download, ariaLabel: `${copy.download}: ${name}` });
  const show = (state, text = copy[state]) => {
    stateEl.textContent = text;
    stateEl.className = `state ${{ ready: "ready", failed: "error" }[state] ?? "missing"}`;
    button.hidden = state === "ready" || state === "unavailable";
    button.disabled = state === "running";
  };
  button.addEventListener("click", async () => {
    show("running", copy.running(0));
    try {
      await downloadTranslation(language, (percent) => show("running", copy.running(percent)));
      show("ready");
    } catch {
      show("failed");
    }
  });
  const availability = await translationAvailability(language);
  show({ available: "ready", unavailable: "unavailable" }[availability] ?? "missing");
  return element("div", { className: "item line" }, element("div", {}, element("h3", { textContent: name }), stateEl), button);
}

export async function showTranslations({ section, container, copy, language }) {
  const names = new Intl.DisplayNames([language], { type: "language" });
  async function refresh() {
    const languages = await neededLanguages();
    section.hidden = languages.length === 0;
    container.replaceChildren(...await Promise.all(languages.map((code) => translationRow(code, names.of(code), copy))));
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.translationPending) void refresh();
  });
  await refresh();
}
