// ---------- The entries in Chrome's right-click menus ----------
import { toggleSite } from "../auto/auto_check.js";
import { checkSelection, requestGoogleNewsPermission } from "./checks.js";
import { startImage } from "./images.js";

const MENU_ID_VERIFY = "infoverify.verifySelection";
const MENU_ID_IMAGE = "infoverify.verifyImage";
const MENU_ID_SITE = "infoverify.toggleSite";

export function createMenus() {
  chrome.contextMenus.create({
    id: MENU_ID_VERIFY,
    title: "Check with InfoVerify",
    contexts: ["selection"]
  });
  chrome.contextMenus.create({
    id: MENU_ID_IMAGE,
    title: "Check Image Text with InfoVerify",
    contexts: ["image"]
  });
  // In the menu of the toolbar icon.
  chrome.contextMenus.create({
    id: MENU_ID_SITE,
    title: "Automatic checks on this website: on/off",
    contexts: ["action"]
  });
}

export function onMenuClick(info, tab) {
  if (info.menuItemId === MENU_ID_SITE) void toggleSite(tab?.url);
  if (info.menuItemId === MENU_ID_IMAGE && tab?.id && info.srcUrl) void startImage(info, tab);
  if (!tab?.id || info.menuItemId !== MENU_ID_VERIFY || !info.selectionText?.trim()) return;

  // Granted when the extension is installed, and then Chrome asks nothing. The user can
  // take it back in Chrome's settings; Chrome then asks, but only in direct response to
  // the click, so this comes before anything is awaited.
  void checkSelection(info, tab, requestGoogleNewsPermission());
}
