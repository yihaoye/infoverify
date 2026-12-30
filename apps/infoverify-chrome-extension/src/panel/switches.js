// ---------- Switches in the side panel ----------
// For the button next to selected text, and for automatic checks on the website of the page.
import { addSite, findSite, getSites, removeSite, requestAccess, siteOf } from "../auto/sites.js";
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

let show = () => {};
let turn = 0;

async function refresh() {
  turn += 1;
  const current = turn;
  const rows = await show();
  if (current === turn) document.getElementById("switches").replaceChildren(...rows);
}

// `url` is empty when Chrome does not say it, or for a page of our own.
export function showSwitches(url, texts) {
  const site = siteOf(url);
  show = async () => {
    const [isOn, sites] = await Promise.all([isButtonOn(), getSites()]);
    const known = site && findSite(sites, url);
    const forButton = switchRow({ text: texts.selectButton, isOn, onChange: (wanted) => (wanted ? turnButtonOn() : turnButtonOff()) });
    if (!site) return [forButton];
    const forSite = switchRow({
      text: texts.auto(known || site),
      note: texts.autoPrivacy,
      isOn: Boolean(known),
      onChange: async (wanted) => {
        if (!wanted) await removeSite(known);
        else if (await requestAccess(site)) await addSite(site);
      }
    });
    return [forButton, forSite];
  };
  return refresh();
}

onButtonChange(() => void refresh());
chrome.storage.onChanged.addListener((changes) => {
  if (changes.autoSites) void refresh();
});
