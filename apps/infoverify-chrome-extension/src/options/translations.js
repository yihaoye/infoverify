// ---------- Chrome's translation, on the Settings page ----------
// Chrome keeps the languages. An extension can have one downloaded, but not delete it.
import { downloadTranslation, getPreferredOutputLanguage, translationAvailability } from "../modules/language.js";
import { element } from "./element.js";

// Chrome's translator knows "zh" and "zh-Hant"; other regional variants are dropped.
function translatorLanguage(tag) {
  const { language, script } = new Intl.Locale(tag).maximize();
  return language === "zh" && script === "Hant" ? "zh-Hant" : language;
}

// Pairs of [from, to]: what the user reads, and what the last check could not translate, into
// English to be checked, and English into the language of the cards. Each needs its own click.
async function neededTranslations() {
  const { translationPending } = await chrome.storage.session.get({ translationPending: "" });
  const output = await getPreferredOutputLanguage();
  const tags = [translationPending, output, ...navigator.languages];
  const languages = [...new Set(tags.filter(Boolean).map(translatorLanguage))].filter((language) => language !== "en");
  return [...languages.map((language) => [language, "en"]), ...(output === "en" ? [] : [["en", output]])];
}

async function translationRow(from, to, name, copy) {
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
      await downloadTranslation(from, to, (percent) => show("running", copy.running(percent)));
      show("ready");
    } catch {
      show("failed");
    }
  });
  const availability = await translationAvailability(from, to);
  show({ available: "ready", unavailable: "unavailable" }[availability] ?? "missing");
  return element("div", { className: "item line" }, element("div", {}, element("h3", { textContent: name }), stateEl), button);
}

export async function showTranslations({ section, container, copy, language }) {
  const names = new Intl.DisplayNames([language], { type: "language" });
  async function refresh() {
    const pairs = await neededTranslations();
    section.hidden = pairs.length === 0;
    container.replaceChildren(...await Promise.all(pairs.map(([from, to]) => translationRow(from, to, `${names.of(from)} → ${names.of(to)}`, copy))));
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.translationPending) void refresh();
  });
  await refresh();
}
