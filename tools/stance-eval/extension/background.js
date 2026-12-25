chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: "eval.html" }));
chrome.runtime.onInstalled.addListener(() => chrome.tabs.create({ url: "eval.html" }));
