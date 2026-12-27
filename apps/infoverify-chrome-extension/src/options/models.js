// ---------- The on-device models, on the Settings page ----------
// The background script downloads and deletes them; this shows how far it is.
import { isModelReady } from "../modules/local_models.js";
import { MANAGED_MODELS, sizeOf } from "../modules/model_files.js";
import { getPreferredAnalysisMode, isFilterDeleted, neededModels } from "../modules/settings.js";
import { element } from "./element.js";

const send = (type, name) => chrome.runtime.sendMessage({ type, name }).catch(() => {});

// What is true of every model right now, by name: { state, percent, note }.
//   ready, running, failed, missing: as they say
//   waiting: it is needed, but its download has not started
// `note` says why a model is of no use at the moment, and it is then not offered.
export async function readModels() {
  const [{ modelDownloads }, needed, mode, filterDeleted] = await Promise.all([
    chrome.storage.session.get({ modelDownloads: {} }), neededModels(), getPreferredAnalysisMode(), isFilterDeleted()
  ]);
  return Promise.all(MANAGED_MODELS.map(async (name) => {
    const { state, percent = 0 } = modelDownloads[name] ?? {};
    const isRunning = state === "running";
    const isReady = await isModelReady(name);
    const current = isReady ? "ready"
      : isRunning ? "running"
        : state === "failed" && (name === "imageText" || needed.includes(name)) ? "failed"
          : needed.includes(name) ? "waiting" : "missing";
    const note = name === "imageText" ? "" : mode === "cloud" ? "cloud" : name === "stance" && filterDeleted ? "filter" : "";
    return { name, state: current, percent, note };
  }));
}

function modelRow(name, copy, size) {
  const { title, about, without } = copy.names[name];
  const button = (text, className = "") => element("button", { type: "button", className, textContent: text, ariaLabel: `${text}: ${title}` });
  const [downloadEl, retryEl, cancelEl, deleteEl] = [button(copy.download), button(copy.retry), button(copy.cancel), button(copy.delete, "danger")];
  const [confirmEl, keepEl] = [button(copy.delete, "danger"), button(copy.keep)];
  const stateEl = element("p", { className: "state", role: "status" });
  const progressEl = element("progress", { max: 100, ariaLabel: title });
  const questionEl = element("div", { className: "confirm", hidden: true },
    element("p", { textContent: without }),
    element("div", { className: "buttons" }, keepEl, confirmEl));

  function ask(isAsking) {
    questionEl.hidden = !isAsking;
    deleteEl.hidden = isAsking;
  }
  downloadEl.addEventListener("click", () => void send("ADD_MODEL", name));
  retryEl.addEventListener("click", () => void send("ADD_MODEL", name));
  cancelEl.addEventListener("click", () => void send("REMOVE_MODEL", name));
  deleteEl.addEventListener("click", () => {
    ask(true);
    keepEl.focus();
  });
  keepEl.addEventListener("click", () => {
    ask(false);
    deleteEl.focus();
  });
  confirmEl.addEventListener("click", () => {
    questionEl.hidden = true;
    // Large files take seconds. The next update comes when they are gone.
    stateEl.textContent = copy.states.deleting;
    void send("REMOVE_MODEL", name);
  });

  const node = element("div", { className: "item" },
    element("div", { className: "line" },
      element("div", {},
        element("h3", {}, `${title} `, element("span", { className: "size", textContent: size })),
        element("p", { className: "help", textContent: about }),
        stateEl),
      element("div", { className: "buttons" }, downloadEl, retryEl, cancelEl, deleteEl)),
    progressEl, questionEl);

  function update({ state, percent, note }) {
    const text = state === "running" ? copy.states.running(percent) : copy.states[state];
    stateEl.textContent = [text, copy.notes[note]].filter(Boolean).join(copy.separator);
    stateEl.className = `state ${state === "failed" ? "error" : state === "ready" && !note ? "ready" : "missing"}`;
    progressEl.hidden = state !== "running";
    progressEl.value = percent;
    downloadEl.hidden = state !== "missing" || Boolean(note);
    retryEl.hidden = state !== "failed";
    cancelEl.hidden = !["running", "waiting", "failed"].includes(state);
    if (state !== "ready") questionEl.hidden = true;
    deleteEl.hidden = state !== "ready" || !questionEl.hidden;
  }
  return { node, update };
}

export async function showModels({ container, totalEl, copy, language }) {
  const sizes = new Intl.NumberFormat(language, { style: "unit", unit: "megabyte", maximumFractionDigits: 0 });
  const format = (bytes) => sizes.format(bytes / 1e6);
  const rows = new Map(MANAGED_MODELS.map((name) => [name, modelRow(name, copy, format(sizeOf(name)))]));
  container.replaceChildren(...[...rows.values()].map(({ node }) => node));

  let latest = 0;
  async function refresh() {
    latest += 1;
    const turn = latest;
    const models = await readModels();
    // A later change was read already.
    if (turn !== latest) return;
    for (const model of models) rows.get(model.name).update(model);
    totalEl.textContent = copy.total(format(models.filter(({ state }) => state === "ready").reduce((sum, { name }) => sum + sizeOf(name), 0)));
  }
  chrome.storage.onChanged.addListener((changes) => {
    if (["modelDownloads", "analysisMode", "stanceLabels", "filterDeleted"].some((key) => key in changes)) void refresh();
  });
  await refresh();
}
