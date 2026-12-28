// ---------- After how many days checks are deleted, on the Settings page ----------
import { MAX_SAVED, keptSince } from "../modules/history.js";
import { countSavedBefore } from "../modules/saved_checks.js";
import { HISTORY_DAYS, historyDays } from "../modules/settings.js";
import { element } from "./element.js";

export async function showHistoryAge({ container, copy, language, onSaved }) {
  const helpEl = element("p", { className: "help", textContent: copy.help(MAX_SAVED.toLocaleString(language)) });
  const selectEl = element("select", { id: "historyDays" }, ...HISTORY_DAYS.map((days) => element("option", { value: days, textContent: days ? copy.after(days) : copy.never })));
  const textEl = element("p");
  const [keepEl, confirmEl] = [element("button", { type: "button", textContent: copy.cancel }), element("button", { type: "button", className: "danger", textContent: copy.confirm })];
  const questionEl = element("div", { className: "confirm", role: "alert", hidden: true }, textEl, element("div", { className: "buttons" }, keepEl, confirmEl));
  container.append(
    element("div", { className: "line" },
      element("div", {}, element("label", { htmlFor: selectEl.id }, element("h3", { textContent: copy.title })), helpEl),
      selectEl),
    questionEl);

  async function store() {
    questionEl.hidden = true;
    await chrome.storage.local.set({ historyDays: Number(selectEl.value) });
    onSaved();
  }
  async function reset() {
    questionEl.hidden = true;
    selectEl.value = await historyDays();
  }

  // The background script deletes them at once, and that cannot be undone.
  selectEl.addEventListener("change", async () => {
    const days = Number(selectEl.value);
    const count = days ? await countSavedBefore(keptSince(days)) : 0;
    if (count === 0) return store();
    textEl.textContent = copy.question(count, days);
    questionEl.hidden = false;
  });
  confirmEl.addEventListener("click", store);
  keepEl.addEventListener("click", async () => {
    await reset();
    selectEl.focus();
  });
  await reset();
}
