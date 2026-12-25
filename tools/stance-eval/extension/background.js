chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: "local.html" }));
chrome.runtime.onInstalled.addListener(() => chrome.tabs.create({ url: "local.html" }));
