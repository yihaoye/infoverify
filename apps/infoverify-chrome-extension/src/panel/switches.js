// ---------- Switches in the side panel ----------
// For the button next to selected text, and for automatic checks on the website of the page.
import { clockTime, readStatus } from "../auto/limits.js";
import { addSite, findSite, getSites, removeSite, requestAccess, siteOf } from "../auto/sites.js";
import { translationAvailability } from "../modules/language.js";
import { isButtonOn, onButtonChange, turnButtonOff, turnButtonOn } from "../select/select_access.js";

function switchRow({ text, note = "", isOn, onChange }) {
  const row = document.createElement("label");
  const words = document.createElement("span");
  const input = document.createElement("input");
  words.append(text);
  if (note) {
    const small = document.createElement("small");
    small.textContent = note;
    words.append(small);
  }
  Object.assign(input, { type: "checkbox", className: "switch", checked: isOn });
  input.setAttribute("role", "switch");
  // Chrome may ask the user first, and the answer can be no.
  input.addEventListener("change", async () => {
    await onChange(input.checked);
    await refresh();
  });
  row.append(words, input);
  return row;
}

// Why nothing is checked at the moment, or that all is well.
async function statusText(tabId, texts) {
  const { name, until } = await readStatus();
  if (name !== "on") return texts[name](clockTime(until));
  const reader = await chrome.tabs.sendMessage(tabId, { type: "READER_STATUS" }).catch(() => null);
  if (!reader) return texts.starting;
  const { translationPending } = await chrome.storage.session.get({ translationPending: "" });
  if (translationPending && await translationAvailability(translationPending, "en") !== "available") {
    return texts.untranslated(new Intl.DisplayNames([document.documentElement.lang], { type: "language" }).of(translationPending));
  }
  return texts.on(reader.passed);
}

// It also changes with the time and with what is read, so it is asked for again and again.
const STATUS_EVERY_MS = 2000;
let showStatus = () => {};
setInterval(() => void showStatus(), STATUS_EVERY_MS);

let show = () => {};
let turn = 0;

async function refresh() {
  turn += 1;
  const current = turn;
  const rows = await show();
  if (current === turn) document.getElementById("switches").replaceChildren(...rows);
}

// `url` is empty when Chrome does not say it, or for a page of our own.
export function showSwitches({ url, tabId }, texts) {
  const site = siteOf(url);
  show = async () => {
    const [isOn, sites] = await Promise.all([isButtonOn(), getSites()]);
    const known = site && findSite(sites, url);
    const forButton = switchRow({ text: texts.selectButton, isOn, onChange: (wanted) => (wanted ? turnButtonOn() : turnButtonOff()) });
    showStatus = () => {};
    if (!site) return [forButton];
    const forSite = switchRow({
      text: texts.auto(known || site),
      note: known ? await statusText(tabId, texts.autoStatus) : texts.autoPrivacy,
      isOn: Boolean(known),
      onChange: async (wanted) => {
        if (!wanted) await removeSite(known);
        else if (await requestAccess(site)) await addSite(site);
      }
    });
    if (known) {
      showStatus = async () => {
        forSite.querySelector("small").textContent = await statusText(tabId, texts.autoStatus);
      };
    }
    return [forButton, forSite];
  };
  return refresh();
}

onButtonChange(() => void refresh());
chrome.storage.onChanged.addListener((changes) => {
  if (changes.autoSites) void refresh();
});
