// ---------- Settings for automatic checks, on the Settings and the welcome page ----------
import { element } from "../options/element.js";
import { AUTO_COPY } from "./auto_copy.js";
import { addSite, clampSeconds, getAutoSettings, MAX_SECONDS, MIN_SECONDS, removeSite, requestAccess, siteOf } from "./sites.js";

// Fills `container`. The page styles it.
export async function showAutoSettings(container, language) {
  const copy = AUTO_COPY[language];
  const siteEl = element("input", { type: "text", placeholder: copy.placeholder, ariaLabel: copy.placeholder, autocomplete: "off", spellcheck: false });
  const addEl = element("button", { type: "submit", textContent: copy.add });
  const formEl = element("form", { className: "autoForm" }, siteEl, addEl);
  const messageEl = element("p", { className: "help", role: "status" });
  const listEl = element("div", { className: "autoSites" });
  const secondsEl = element("input", { type: "number", min: MIN_SECONDS, max: MAX_SECONDS, step: 1 });
  container.replaceChildren(
    element("p", { className: "help", textContent: copy.about }),
    element("p", { className: "help", textContent: copy.privacy }),
    formEl, messageEl, listEl,
    element("label", { className: "autoSeconds" }, element("span", { textContent: copy.seconds }), secondsEl),
    element("details", {},
      element("summary", { textContent: copy.how }),
      element("p", { className: "help", textContent: copy.marks }),
      element("p", { className: "help", textContent: copy.limits }))
  );

  async function refresh() {
    const { sites, seconds } = await getAutoSettings();
    secondsEl.value = seconds;
    listEl.replaceChildren(...sites.map((site) => {
      const button = element("button", { type: "button", textContent: copy.remove, ariaLabel: `${copy.remove} ${site}` });
      button.addEventListener("click", () => {
        messageEl.textContent = "";
        void removeSite(site);
      });
      return element("div", { className: "row" }, element("span", { textContent: site }), button);
    }));
    if (sites.length === 0) listEl.append(element("p", { className: "help", textContent: copy.none }));
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    const site = siteOf(siteEl.value);
    if (!site) {
      messageEl.textContent = copy.invalid;
      return;
    }
    const isAdded = await requestAccess(site);
    if (isAdded) await addSite(site);
    messageEl.textContent = isAdded ? copy.added(site) : copy.declined(site);
    if (isAdded) siteEl.value = "";
  });
  secondsEl.addEventListener("change", async () => {
    secondsEl.value = clampSeconds(secondsEl.value);
    await chrome.storage.local.set({ autoSeconds: Number(secondsEl.value) });
  });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.autoSites || changes.autoSeconds) void refresh();
  });
  await refresh();
  return copy.heading;
}
