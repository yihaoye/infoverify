import { AutoModelForSequenceClassification, AutoTokenizer, env } from "./vendor/transformers.min.js";
import { buildLocalEvidencePrompt, buildLocalInstructions, buildLocalResponseSchema } from "./app/prompt.js";
import { createLanguageModelSession, getModelAvailability } from "./app/model.js";
import { parseAssessmentJson } from "./app/normalize.js";
import { MODELS } from "./models.js";
import { median, score } from "./metrics.js";

env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL("vendor/");
env.allowLocalModels = false;

const { cases } = await (await fetch("dataset.json")).json();
const results = [];
const statusEl = document.getElementById("status");
const setStatus = (text) => { statusEl.textContent = text; };

function environment() {
  return {
    userAgent: navigator.userAgent,
    cores: navigator.hardwareConcurrency,
    memoryGB: navigator.deviceMemory,
    crossOriginIsolated: globalThis.crossOriginIsolated,
    wasmThreads: env.backends.onnx.wasm.numThreads
  };
}

function record(run) {
  run.score = score(run.predictions);
  run.msPerCase = median(run.caseMs);
  results.push(run);
  const row = document.createElement("tr");
  const cells = [
    run.model,
    run.input,
    `${(run.score.accuracy * 100).toFixed(0)}% (${run.score.correct}/${run.score.n})`,
    run.score.flips,
    `${Math.round(run.msPerCase)} ms`,
    `${(run.loadMs / 1000).toFixed(1)} s`
  ];
  row.append(...cells.map((text) => Object.assign(document.createElement("td"), { textContent: text })));
  document.getElementById("rows").append(row);
  document.getElementById("json").value = JSON.stringify({ environment: environment(), results });
}

// Same instructions, evidence prompt and output schema as the shipped panel.
// Like the panel, Nano reads English text and labels all headlines of a claim
// in one answer. Dates are left out because the dataset has none.
async function runNano() {
  const availability = await getModelAvailability();
  if (availability !== "available") throw new Error(`Gemini Nano 不可用（状态：${availability}）。请先在 InfoVerify 里下载本地模型。`);
  const run = { model: "Gemini Nano", input: "english", loadMs: 0, caseMs: [], predictions: [], raw: [] };
  const loads = [];
  for (const [index, item] of cases.entries()) {
    setStatus(`Gemini Nano：${index + 1}/${cases.length}`);
    let startedAt = performance.now();
    const session = await createLanguageModelSession("en");
    if (session.append) await session.append([{ role: "user", content: buildLocalInstructions("en", "en") }]);
    loads.push(performance.now() - startedAt);
    const evidence = buildLocalEvidencePrompt(
      { analysisText: item.claim_en },
      { items: item.items.map((news) => ({ title: news.title, title_en: news.title_en, source: news.source })) },
      null
    );
    const prompt = session.append ? evidence : `${buildLocalInstructions("en", "en")}\n\n${evidence}`;
    startedAt = performance.now();
    let raw = "";
    try {
      raw = await session.prompt(prompt, { responseConstraint: buildLocalResponseSchema(), omitResponseConstraintInput: true });
    } catch (err) {
      raw = `ERROR ${err?.message || err}`;
    }
    run.caseMs.push(performance.now() - startedAt);
    session.destroy?.();
    const parsed = parseAssessmentJson(raw);
    run.raw.push(raw);
    item.items.forEach((news, position) => run.predictions.push({
      id: item.id, lang: item.lang, gold: news.label, pred: parsed?.stances?.[position] || ""
    }));
  }
  run.loadMs = median(loads);
  record(run);
}

const NLI_TO_STANCE = { entailment: "support", contradiction: "contradict", neutral: "irrelevant" };

async function runNli({ id, revision, dtype, inputs }) {
  setStatus(`${id}：下载 / 载入中`);
  let startedAt = performance.now();
  const options = { revision, dtype, device: "wasm" };
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(id, { revision }),
    AutoModelForSequenceClassification.from_pretrained(id, options)
  ]);
  const loadMs = performance.now() - startedAt;
  const labels = Object.entries(model.config.id2label).map(([index, name]) => [Number(index), NLI_TO_STANCE[name.toLowerCase()]]);

  const infer = async (premises, hypothesis) => {
    const { logits } = await model({
      ...tokenizer(premises, { text_pair: premises.map(() => hypothesis), padding: true, truncation: true })
    });
    return logits.tolist().map((row) => {
      const max = Math.max(...row);
      const exp = row.map((value) => Math.exp(value - max));
      const sum = exp.reduce((a, b) => a + b, 0);
      return Object.fromEntries(labels.map(([index, stance]) => [stance, exp[index] / sum]));
    });
  };
  await infer(["Warm-up headline"], "Warm-up claim.");

  for (const input of inputs) {
    const run = { model: `${id} (${dtype})`, input, loadMs, caseMs: [], predictions: [] };
    for (const [index, item] of cases.entries()) {
      setStatus(`${id}：${input} ${index + 1}/${cases.length}`);
      const claim = input === "english" ? item.claim_en : item.claim;
      const titles = item.items.map((news) => (input === "english" ? news.title_en : news.title));
      startedAt = performance.now();
      // Headline is the premise, claim the hypothesis: "does this headline
      // entail or contradict the claim?"
      const probabilities = await infer(titles, claim);
      run.caseMs.push(performance.now() - startedAt);
      item.items.forEach((news, position) => {
        const probs = probabilities[position];
        const pred = Object.keys(probs).reduce((a, b) => (probs[b] > probs[a] ? b : a));
        run.predictions.push({ id: item.id, lang: item.lang, gold: news.label, pred, probs });
      });
    }
    record(run);
  }
  await model.dispose();
}

async function guarded(task) {
  const buttons = [...document.querySelectorAll("button")];
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await task();
    setStatus("完成。请点“复制结果”，把内容发回对话。");
  } catch (err) {
    setStatus(`出错：${err?.message || err}`);
    throw err;
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

const runAllNli = async () => { for (const model of MODELS) await runNli(model); };
document.getElementById("nano").addEventListener("click", () => guarded(runNano));
document.getElementById("nli").addEventListener("click", () => guarded(runAllNli));
document.getElementById("copy").addEventListener("click", async () => {
  if (results.length === 0) return setStatus("还没有结果，请先运行一个测试。");
  await navigator.clipboard.writeText(document.getElementById("json").value);
  setStatus("已复制。");
});

// Entry point for run.mjs.
globalThis.stanceEval = { runNano, runAllNli, results: () => ({ environment: environment(), results }) };
