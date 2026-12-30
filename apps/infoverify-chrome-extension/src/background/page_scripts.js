// ---------- Scripts that Chrome starts by itself on some websites ----------

// Makes Chrome run `files` on the websites of `matches`, and nowhere when there are none.
// Registered scripts are lost with every update of the extension.
export async function keepPageScript(id, matches, files) {
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (matches.length === 0) {
    if (registered.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    return;
  }
  if (registered.length > 0) await chrome.scripting.updateContentScripts([{ id, matches, js: files }]);
  else await chrome.scripting.registerContentScripts([{ id, matches, js: files, runAt: "document_idle", persistAcrossSessions: true }]);
  // Pages that are open already.
  for (const tab of await chrome.tabs.query({ url: matches })) {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files }).catch(() => {});
  }
}
