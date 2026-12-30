// ---------- Websites with automatic checks ----------
// None at first. Each is added by the user, and Chrome then asks for access to that
// website only. Stored on this device, because the access is not synced either.
import { MARK_SCRIPTS } from "../modules/constants.js";
import { keepPageScript } from "../background/page_scripts.js";

const SCRIPT_ID = "auto";
const SCRIPTS = [...MARK_SCRIPTS, "src/auto/reader.js"];

// With its subdomains.
export const patternOf = (site) => `*://*.${site}/*`;

// "https://www.bbc.com/news" and "bbc.com" both give "bbc.com"; "" when it is no website.
export function siteOf(text) {
  const typed = String(text || "").trim().toLowerCase();
  if (!typed || /\s/.test(typed)) return "";
  try {
    const { protocol, hostname } = new URL(/^[a-z][a-z\d+.-]*:\/\//.test(typed) ? typed : `https://${typed}`);
    const site = hostname.replace(/^www\.|\.$/g, "");
    const isWebsite = /^https?:$/.test(protocol) && /^(?=.*[a-z])[a-z\d-]+(?:\.[a-z\d-]+)+$/.test(site);
    return isWebsite ? site : "";
  } catch {
    return "";
  }
}

export async function getSites() {
  const { autoSites } = await chrome.storage.local.get({ autoSites: [] });
  return autoSites;
}

export function findSite(sites, url) {
  const site = siteOf(url);
  return sites.find((known) => site === known || site.endsWith(`.${known}`)) || "";
}

// Call it directly from a click, before anything is awaited: Chrome shows its prompt only
// then. False when declined.
export const requestAccess = (site) => chrome.permissions.request({ origins: [patternOf(site)] }).catch(() => false);

export async function addSite(site) {
  const sites = await getSites();
  await chrome.storage.local.set({ autoSites: [...new Set([...sites, site])].sort() });
}

export async function removeSite(site) {
  const sites = await getSites();
  await chrome.storage.local.set({ autoSites: sites.filter((other) => other !== site) });
  await chrome.permissions.remove({ origins: [patternOf(site)] }).catch(() => false);
}

// Makes Chrome start the reader on the chosen websites. Access can be taken back in Chrome's
// settings.
export async function registerReader() {
  const sites = await getSites();
  const allowed = [];
  for (const site of sites) {
    if (await chrome.permissions.contains({ origins: [patternOf(site)] })) allowed.push(site);
  }
  await keepPageScript(SCRIPT_ID, allowed.map(patternOf), SCRIPTS);
}
