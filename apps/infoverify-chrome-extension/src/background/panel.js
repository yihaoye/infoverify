// ---------- The side panel with the checks of one page ----------
import { restoreMarks } from "./pages.js";

const HISTORY_PATH = "src/history/history.html";

// The panel belongs to the tab: Chrome hides it while another tab is shown. The click also
// lets the extension see the address of the page, until the tab shows another website.
export function openPanel(tab) {
  const { id: tabId } = tab;
  void chrome.sidePanel.setOptions({ tabId, path: `src/panel/panel.html?tab=${tabId}`, enabled: true });
  // Chrome only allows it in direct response to the click, so nothing is awaited before.
  chrome.sidePanel.open({ tabId }).then(
    // For a panel that is open already.
    () => chrome.runtime.sendMessage({ type: "ICON_CLICKED", tabId }).catch(() => {}),
    // Some windows have no side panel, such as those of installed web apps.
    () => chrome.tabs.create({ url: HISTORY_PATH })
  );
  if (tab.url) void restoreMarks(tab);
}
