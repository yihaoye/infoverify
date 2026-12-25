import {
  AutoModelForCausalLM, AutoModelForSequenceClassification, AutoTokenizer, DynamicCache, Tensor, env
} from "./vendor/transformers.min.js";
import { fitOffsets, fitPolarity, fitRelevance, pick, polarity } from "./fit.js";
import { median, score } from "./metrics.js";

env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL("vendor/");
env.allowLocalModels = false;

const RERANKER = { id: "Horizon-Labs/multilingual-reranker-small", revision: "71cee4be46041e0d204350b57189e5903fe735e1" };
const NLI = { id: "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7", revision: "b5113eb38ab63efdd7f280f8c144ea8b13f978ce" };
const GENERATORS = {
  qwen08: { id: "onnx-community/Qwen3.5-0.8B-ONNX-OPT", revision: "9a4c21d8f724176b0a7edaaed36303044451886e" },
  qwen2: { id: "onnx-community/Qwen3.5-2B-ONNX-OPT", revision: "ed446636739bf426e73c5a00714fd8e010d36c21" },
  lfm3: { id: "onnx-community/LFM3-1.7B-ONNX", revision: "65693412fd6c53fe9bddcebf5e0a99fa08f2a870" },
  gemma4: { id: "onnx-community/gemma-4-E2B-it-ONNX", revision: "6f21c99d7e18237f8d2ce92aadfdbfeba877f63a" }
};

const loadCases = async (name) => (await (await fetch(name)).json()).cases;
// ?limit=N runs only the first N claims of each set, as a quick smoke test.
const limit = Number(new URLSearchParams(location.search).get("limit")) || undefined;
const tuning = (await loadCases("dataset.json")).slice(0, limit);
const testing = (await loadCases("dataset-news.json")).slice(0, limit);
const results = [];
const setStatus = (text) => { document.getElementById("status").textContent = text; };

function environment() {
  return {
    userAgent: navigator.userAgent,
    cores: navigator.hardwareConcurrency,
    memoryGB: navigator.deviceMemory,
    webgpu: Boolean(navigator.gpu),
    wasmThreads: env.backends.onnx.wasm.numThreads
  };
}

// Runs `judge(claim, titles)` over a data set, returning one row per headline
// and the time per claim (all of its headlines together).
async function collect(cases, judge, label) {
  const rows = [];
  const caseMs = [];
  for (const [index, item] of cases.entries()) {
    setStatus(`${label}：${index + 1}/${cases.length}`);
    const startedAt = performance.now();
    const outputs = await judge(item.claim, item.items.map((news) => news.title));
    caseMs.push(performance.now() - startedAt);
    item.items.forEach((news, position) => rows.push({
      id: item.id, lang: item.lang, gold: news.label, sameName: Boolean(news.same_name), ...outputs[position]
    }));
  }
  return { rows, caseMs };
}

function record({ name, device, rows, caseMs, loadMs, fitted }) {
  const sameName = rows.filter((row) => row.sameName);
  const run = {
    name, device, loadMs, fitted, caseMs,
    msPerCase: median(caseMs),
    score: score(rows),
    sameNameExcluded: sameName.filter((row) => row.pred === "irrelevant").length,
    sameNameTotal: sameName.length,
    predictions: rows
  };
  results.push(run);
  const row = document.createElement("tr");
  row.append(...[
    name, device,
    `${(run.score.accuracy * 100).toFixed(0)}% (${run.score.correct}/${run.score.n})`,
    `${run.sameNameExcluded}/${run.sameNameTotal}`,
    run.score.flips,
    `${Math.round(run.msPerCase)} ms`,
    `${(loadMs / 1000).toFixed(1)} s`
  ].map((text) => Object.assign(document.createElement("td"), { textContent: text })));
  document.getElementById("rows").append(row);
  document.getElementById("json").value = JSON.stringify({ environment: environment(), results });
}

async function loadPairModel({ id, revision }) {
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(id, { revision }),
    AutoModelForSequenceClassification.from_pretrained(id, { revision, dtype: "q8", device: "wasm" })
  ]);
  const infer = async (first, second) =>
    (await model({ ...tokenizer(first, { text_pair: second, padding: true, truncation: true }) })).logits.tolist();
  await infer(["Warm-up"], ["Warm-up"]);
  return { model, infer };
}

// Step 1 decides relevant / irrelevant; step 2 only splits what is left into
// support / contradict.
async function runPipeline() {
  setStatus("重排模型：下载 / 载入中");
  let startedAt = performance.now();
  const reranker = await loadPairModel(RERANKER);
  const rerankerLoadMs = performance.now() - startedAt;
  const relevance = async (claim, titles) =>
    (await reranker.infer(titles.map(() => claim), titles)).map(([value]) => ({ relevance: value }));
  const threshold = fitRelevance((await collect(tuning, relevance, "重排模型定阈值")).rows);
  const ranked = await collect(testing, relevance, "重排模型");
  // Scored as two classes: anything relevant counts as correct for both labels.
  record({
    name: "重排（只分相关 / 无关）", device: "CPU", loadMs: rerankerLoadMs, fitted: { threshold }, caseMs: ranked.caseMs,
    rows: ranked.rows.map((row) => ({
      ...row,
      pred: row.relevance < threshold ? "irrelevant" : row.gold === "irrelevant" ? "relevant" : row.gold
    }))
  });

  setStatus("NLI 模型：下载 / 载入中");
  startedAt = performance.now();
  const nli = await loadPairModel(NLI);
  const nliLoadMs = performance.now() - startedAt;
  // id2label of this model: entailment, neutral, contradiction.
  const stance = async (claim, titles) =>
    (await nli.infer(titles, titles.map(() => claim))).map(([entail, neutral, contradict]) => ({ scores: [entail, contradict, neutral] }));
  const offset = fitPolarity((await collect(tuning, stance, "NLI 定阈值")).rows);
  const combined = await collect(testing, async (claim, titles) => {
    const scores = await relevance(claim, titles);
    const kept = titles.filter((_, index) => scores[index].relevance >= threshold);
    const stances = kept.length > 0 ? await stance(claim, kept) : [];
    return scores.map((item) => ({
      pred: item.relevance < threshold ? "irrelevant" : polarity(stances.shift().scores, offset)
    }));
  }, "重排 + NLI");
  record({
    name: "重排 + NLI（支持 / 反对 / 无关）", device: "CPU", loadMs: rerankerLoadMs + nliLoadMs, fitted: { threshold, offset }, ...combined
  });
  await reranker.model.dispose();
  await nli.model.dispose();
}

const SYSTEM = `Compare a news headline with a claim. Answer with one letter.
A = the headline reports the same claim as true
B = the headline denies or debunks the claim, or reports facts that conflict with it
C = the headline is about a different event, topic, person or company, or takes no side
Sharing keywords or a name is not enough for A or B.`;
const EXAMPLES = [
  ["Tesla recalled the Model Y in Norway.", "Norway orders Tesla Model Y recall over steering fault", "A"],
  ["Tesla recalled the Model Y in Norway.", "No Model Y recall in Norway, Tesla says, calling reports false", "B"],
  ["Tesla recalled the Model Y in Norway.", "Nikola Tesla museum reopens in Belgrade", "C"],
  ["某市地铁票价下调。", "某市地铁今起涨价", "B"],
  ["某市地铁票价下调。", "某市地铁新线路开通", "C"],
  ["某市地铁票价下调。", "某市宣布地铁降价", "A"]
];
const userTurn = (claim, title) => `Claim: ${claim}\nHeadline: ${title}\nAnswer:`;

// Reads the scores of the letters A / B / C after a single forward pass, so
// nothing is generated. The instructions and examples are processed once and
// their cache is reused for every headline.
async function runGenerator(key) {
  const { id, revision } = GENERATORS[key];
  const name = id.split("/")[1].replace(/-ONNX.*/, "");
  // The 4-bit embeddings of these exports have no CPU kernel in the browser.
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error("这个模型需要 WebGPU 显卡加速，当前浏览器没有可用的显卡。");
  const device = "webgpu";
  const dtype = adapter.features.has("shader-f16") ? "q4f16" : "q4";
  setStatus(`${name}：下载 / 载入中`);
  const startedAt = performance.now();
  const tokenizer = await AutoTokenizer.from_pretrained(id, { revision });
  const model = await AutoModelForCausalLM.from_pretrained(id, { revision, device, dtype });
  const encode = (text) => tokenizer.encode(text, { add_special_tokens: false });
  const letters = ["A", "B", "C"].map((letter) => encode(letter)[0]);

  const forward = (ids, length, cache) => model({
    input_ids: new Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    attention_mask: new Tensor("int64", new BigInt64Array(length).fill(1n), [1, length]),
    num_logits_to_keep: new Tensor("int64", [1n], []),
    ...(cache ? { past_key_values: cache } : {})
  });
  const render = (claim, title) => tokenizer.apply_chat_template([
    { role: "system", content: SYSTEM },
    ...EXAMPLES.flatMap(([exampleClaim, exampleTitle, answer]) => [
      { role: "user", content: userTurn(exampleClaim, exampleTitle) },
      { role: "assistant", content: answer }
    ]),
    { role: "user", content: userTurn(claim, title) }
  ], { tokenize: false, add_generation_prompt: true, enable_thinking: false });

  const sample = render("x", "y");
  const prefix = sample.slice(0, sample.lastIndexOf("Claim: ") + "Claim:".length);
  const prefixIds = encode(prefix);
  const prefixOutput = await forward(prefixIds, prefixIds.length);
  const cache = new DynamicCache(Object.fromEntries(
    Object.entries(prefixOutput)
      .filter(([output]) => output.startsWith("present"))
      .map(([output, tensor]) => [output.replace(/^present_/, "past_").replace(/^present\./, "past_key_values."), tensor])
  ));

  const judge = async (claim, titles) => {
    const outputs = [];
    for (const title of titles) {
      const ids = encode(render(claim, title).slice(prefix.length));
      const output = await forward(ids, prefixIds.length + ids.length, cache);
      const [, steps, vocabulary] = output.logits.dims;
      const logits = output.logits.to("float32").data;
      outputs.push({ scores: letters.map((letter) => logits[(steps - 1) * vocabulary + letter]) });
      for (const tensor of Object.values(output)) await tensor.dispose();
    }
    return outputs;
  };
  await judge("Warm-up claim.", ["Warm-up headline"]);
  const loadMs = performance.now() - startedAt;

  const offsets = fitOffsets((await collect(tuning, judge, `${name} 定阈值`)).rows);
  const run = await collect(testing, judge, name);
  record({
    name, device: `显卡 (${dtype})`, loadMs, caseMs: run.caseMs, fitted: { offsets },
    rows: run.rows.map((row) => ({ ...row, pred: pick(row.scores, offsets) }))
  });
  await model.dispose();
}

async function guarded(task) {
  const buttons = [...document.querySelectorAll("button")];
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await task();
    setStatus("完成。可以继续运行别的方案，或点“复制结果”发回对话。");
  } catch (err) {
    setStatus(`出错：${err?.message || err}`);
    throw err;
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

const run = (key) => (key === "pipeline" ? runPipeline() : runGenerator(key));
for (const button of document.querySelectorAll("[data-run]")) {
  button.addEventListener("click", () => guarded(() => run(button.dataset.run)));
}
document.getElementById("copy").addEventListener("click", async () => {
  if (results.length === 0) return setStatus("还没有结果，请先运行一个测试。");
  await navigator.clipboard.writeText(document.getElementById("json").value);
  setStatus("已复制。");
});

// Entry point for run-local.mjs.
globalThis.localEval = { run, results: () => ({ environment: environment(), results }) };
