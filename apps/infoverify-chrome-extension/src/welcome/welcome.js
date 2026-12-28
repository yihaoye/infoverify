// ---------- Welcome page: opened after the installation and after some updates ----------
// Explains the access to Google News and has texts to try the right-click on.
import { getPreferredOutputLanguage } from "../modules/language.js";
import { isModelReady } from "../modules/local_models.js";
import { neededModels } from "../modules/settings.js";
import { showAutoSettings } from "../auto/auto_settings.js";
import { WELCOME_COPY } from "./welcome_copy.js";

// Old news that many publishers covered (green on 2026-12-28) and a false claim that several
// contradict, because it was Facebook (red). Results come from a live search and can change. In English, because
// that finds the most articles.
const SAMPLES = [
  "Chandrayaan-3 landed on the Moon.",
  "Google bought WhatsApp for about $19 billion in 2014."
];

const byId = (id) => document.getElementById(id);
const language = await getPreferredOutputLanguage();
const copy = WELCOME_COPY[language];

function item(text, className = "") {
  const node = document.createElement("li");
  node.textContent = text;
  node.className = className;
  return node;
}

function sample(text) {
  const box = document.createElement("p");
  const words = document.createElement("span");
  box.className = "sample";
  words.textContent = text;
  box.append(words);
  return box;
}

async function showModelState() {
  const ready = !(await neededModels()).includes("news") || await isModelReady("news");
  const { modelDownloads } = await chrome.storage.session.get({ modelDownloads: {} });
  const { state, percent = 0 } = modelDownloads.news ?? {};
  const failed = !ready && state === "failed";
  byId("statusText").textContent = ready ? copy.ready : failed ? copy.failed : copy.preparing(percent);
  byId("progress").hidden = ready || failed;
  byId("progress").value = percent;
  byId("retry").hidden = !failed;
}

// The background script cannot put its scripts into this page, so it asks for the mark.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "MARK_SELECTION") return;
  globalThis.infoverifyMarks.start(message.runId);
  respond(true);
});

byId("retry").addEventListener("click", () => void chrome.runtime.sendMessage({ type: "DOWNLOAD_MISSING_MODELS" }).catch(() => {}));
chrome.storage.onChanged.addListener((changes) => {
  if (changes.modelDownloads) void showModelState();
});

document.documentElement.lang = language;
document.title = `${copy.heading} · InfoVerify`;
for (const id of ["heading", "intro", "tryHeading", "colorsHeading", "privacyHeading", "more", "retry"]) byId(id).textContent = copy[id];
byId("steps").append(...copy.steps.map((text) => item(text)));
byId("colors").append(...Object.entries(copy.colors).map(([outcome, text]) => item(text, `sign ${outcome}`)));
byId("privacy").append(...copy.privacy.map((text) => item(text)));
byId("samples").append(...SAMPLES.map(sample));
byId("autoHeading").textContent = await showAutoSettings(byId("auto"), language);
await showModelState();
