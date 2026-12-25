// Assembles the unpacked test extension in dist/ from extension/, the dataset,
// transformers.js, and the shipped panel modules that build Nano's prompt.
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = here("dist/");

await rm(dist, { recursive: true, force: true });
await cp(here("extension/"), dist, { recursive: true });
for (const name of ["dataset.json", "dataset-news.json"]) await cp(here(name), dist + name);
await cp(here("../../apps/infoverify-chrome-extension/src/panel/modules/"), `${dist}app/`, { recursive: true });

await mkdir(`${dist}vendor`);
await cp(here("node_modules/@huggingface/transformers/dist/transformers.min.js"), `${dist}vendor/transformers.min.js`);
const ort = here("node_modules/onnxruntime-web/dist/");
for (const name of await readdir(ort)) {
  if (/^ort-wasm-simd-threaded\.asyncify\.(mjs|wasm)$/.test(name)) await cp(ort + name, `${dist}vendor/${name}`);
}
console.log("Built dist/. Load it at chrome://extensions with \"Load unpacked\".");
