// ---------- Whether the button next to selected text is on ----------
// It needs access to all websites. The user turns it on, and Chrome then asks. Automatic
// checks do not follow from that access: they have their own list of websites (sites.js).
import { keepPageScript } from "../background/page_scripts.js";
import { tellPages } from "../background/pages.js";

const ACCESS = { origins: ["*://*/*"] };

export async function isButtonOn() {
  const { selectButton } = await chrome.storage.local.get({ selectButton: false });
  return selectButton && await chrome.permissions.contains(ACCESS);
}

// Call it directly from a click: Chrome shows its prompt only then, and only the first time.
export async function turnButtonOn() {
  if (await chrome.permissions.request(ACCESS).catch(() => false)) await chrome.storage.local.set({ selectButton: true });
}

// The access stays until the user takes it back in Chrome. Giving it back here would also take
// away Google News, which came with the installation, and Chrome would ask for that again
// (Chromium 159, 2026-12-30).
export const turnButtonOff = () => chrome.storage.local.set({ selectButton: false });

export function onButtonChange(listener) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.selectButton) listener();
  });
  chrome.permissions.onRemoved.addListener(listener);
}

// Makes Chrome start the button on all websites, or takes it out of the open pages.
export async function registerButton() {
  const isOn = await isButtonOn();
  await keepPageScript("select", isOn ? ACCESS.origins : [], ["src/theme.js", "src/select/select_button.js"]);
  if (isOn) return;
  const tabs = await chrome.tabs.query({});
  await tellPages({ type: "SELECT_BUTTON_OFF" }, ...tabs.map(({ id }) => id));
}
