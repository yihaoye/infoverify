// ---------- Worker that runs the local models, so the page stays responsive ----------
import { Tokenizer } from "../vendor/tokenizers.min.mjs";
import { answerInOrder, loadFiles, ort } from "./worker_models.js";

const MAX_TOKENS = 512;

const models = new Map();

async function loadModel(name) {
  const { tokenizer, config, ...sessions } = await loadFiles(name);
  return { tokenizer: new Tokenizer(tokenizer, config), ...sessions };
}

function getModel(name) {
  if (!models.has(name)) {
    const loading = loadModel(name);
    // A failed load must not be remembered, or a retry could never succeed.
    loading.catch(() => models.delete(name));
    models.set(name, loading);
  }
  return models.get(name);
}

// 0 for the first text of a pair and 1 for the second, for the models that ask for it. Each text
// ends with the same token.
const textOf = (ids) => ids.map((_, index) => Number(index > ids.indexOf(ids.at(-1))));

const idTensor = (ids) => new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);

// Drops tokens from the longer text until the pair fits, keeping both readable.
function encodePair(tokenizer, first, second) {
  let encoded = tokenizer.encode(first, { text_pair: second });
  while (encoded.ids.length > MAX_TOKENS) {
    const keep = (MAX_TOKENS / encoded.ids.length) * 0.95;
    if (first.length >= second.length) first = first.slice(0, Math.floor(first.length * keep));
    else second = second.slice(0, Math.floor(second.length * keep));
    encoded = tokenizer.encode(first, { text_pair: second });
  }
  return encoded.ids;
}

// One pair at a time: the 8-bit models give slightly different results when
// batched, so a score would depend on which other headlines were found.
async function score(name, pairs) {
  const { tokenizer, model: session } = await getModel(name);
  const results = [];
  for (const [first, second] of pairs) {
    const ids = encodePair(tokenizer, first, second);
    const inputs = { input_ids: ids, attention_mask: ids.map(() => 1), token_type_ids: textOf(ids) };
    const output = await session.run(Object.fromEntries(session.inputNames.map((input) => [input, idTensor(inputs[input])])));
    results.push(Array.from(output[session.outputNames[0]].data));
  }
  return results;
}

answerInOrder(({ name, input }) => score(name, input));
