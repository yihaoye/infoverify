// Reads the images of images.json with the extension's own code, in Chromium, and compares
// the text with what is written in them.
//
//   node tools/ocr-eval/run.mjs [small|tiny|medium ...] [--find=small] [--show] [--only=text]
//
// Needs Playwright with Chromium. Models and images are downloaded once to .cache/.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const HERE = import.meta.dirname;
const EXTENSION = path.join(HERE, "../../apps/infoverify-chrome-extension");
const CACHE = path.join(HERE, ".cache");
const flags = process.argv.slice(2).filter((arg) => arg.startsWith("--"));
const flag = (name) => flags.find((arg) => arg.startsWith(`--${name}`))?.split("=")[1] ?? (flags.includes(`--${name}`) ? "yes" : "");
const sizes = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const images = JSON.parse(fs.readFileSync(path.join(HERE, "images.json"))).images.filter(({ id }) => id.includes(flag("only")));

async function cached(url, name) {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return file;
}

// ---------- Drawn images ----------
const escape = (text) => text.replace(/[&<]/g, (char) => (char === "&" ? "&amp;" : "&lt;"));

function markup({ layout, text, dark, width = 600, tilt = 0 }) {
  const [front, back, soft] = dark ? ["#e7e9ea", "#000000", "#71767b"] : ["#0f1419", "#ffffff", "#536471"];
  const paragraphs = text.map((part) => `<p>${escape(part)}</p>`).join("");
  const inner = {
    post: `<div style="padding:16px;font:17px/1.4 Arial,'Noto Sans CJK SC',sans-serif"><b>News Watcher</b> <span style="color:${soft}">@newswatcher42 · 3h</span>${paragraphs}
      <div style="color:${soft};font-size:14px">10:42 AM · Dec 26, 2026 · 1.2M Views<br><br>2.4K &nbsp; 8.1K &nbsp; 31K</div></div>`,
    article: `<div style="padding:24px;font:18px/1.6 Georgia,serif"><div style="color:#b80000;font:bold 13px Arial">WORLD</div><h1 style="font-size:32px;line-height:1.2">${escape(text[0])}</h1>${text.slice(1).map((part) => `<p>${escape(part)}</p>`).join("")}</div>`,
    headline: `<div style="padding:28px"><h1 style="font:bold 34px/1.2 Georgia,serif;transform:rotate(${tilt}deg)">${escape(text[0])}</h1></div>`,
    overlay: `<div style="height:340px;display:flex;align-items:end;background:linear-gradient(120deg,#345,#c96 40%,#fed 60%,#486)"><h1 style="margin:16px;color:#fff;font:bold 30px/1.25 Arial,'Noto Sans CJK SC',sans-serif;text-shadow:0 0 6px #000">${escape(text[0])}</h1></div>`
  }[layout];
  return `<body style="margin:0"><div id="shot" style="width:${width}px;overflow:hidden;color:${front};background:${back}">${inner}</div>`;
}

async function drawn(browser, image) {
  const page = await browser.newPage({ deviceScaleFactor: image.zoom || 1, viewport: { width: 700, height: 900 } });
  await page.setContent(markup(image));
  const bytes = await page.locator("#shot").screenshot({ type: "jpeg", quality: image.quality || 80 });
  await page.close();
  return bytes;
}

// ---------- Score ----------
const words = (text) => text.toLowerCase().normalize("NFKC").replace(/[’‘]/g, "'").match(/[\p{Script=Han}]|[\p{L}\p{N}'%$.,-]*[\p{L}\p{N}%]/gu) || [];

// How many words of `expected` were read, in order.
function wordsRead(expected, read) {
  let row = new Array(read.length + 1).fill(0);
  for (const word of expected) {
    const next = [0];
    for (let index = 0; index < read.length; index += 1) next.push(word === read[index] ? row[index] + 1 : Math.max(row[index + 1], next[index]));
    row = next;
  }
  return row.at(-1);
}

// ---------- Run ----------
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".html": "text/html" };
const server = http.createServer((request, response) => {
  const url = decodeURIComponent(request.url);
  const file = url.startsWith("/cache/") ? path.join(CACHE, url.slice(7)) : path.join(EXTENSION, url);
  const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
  if (url === "/") return response.writeHead(200, { ...headers, "Content-Type": "text/html" }).end("<!doctype html>");
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { ...headers, "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.on("listening", resolve));

const browser = await chromium.launch();
const files = new Map();
for (const image of images) {
  const name = `${image.id}.img`;
  if (image.url) await cached(image.url, name);
  else {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, name), await drawn(browser, image));
  }
  files.set(image.id, name);
}

for (const size of sizes.length ? sizes : ["small"]) {
  const find = flag("find") || size;
  const model = (part, which) => cached(`https://huggingface.co/PaddlePaddle/PP-OCRv6_${part}_${which}_onnx/resolve/main/inference.onnx`, `${part}_${which}.onnx`);
  await model(find, "det");
  await model(size, "rec");
  await cached(`https://huggingface.co/PaddlePaddle/PP-OCRv6_${size}_rec_onnx/resolve/main/inference.yml`, `${size}.yml`);
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const loadMs = await page.evaluate(async ({ find, size, max }) => {
    const [ort, { readImage, FIND_SIZE }, { parseCharacters }] = await Promise.all([import("/src/vendor/ort.wasm.min.mjs"), import("/src/ocr/ocr.js"), import("/src/ocr/text_layout.js")]);
    if (max) FIND_SIZE.max = max;
    ort.env.wasm.wasmPaths = new URL("/src/vendor/", location.href).href;
    ort.env.wasm.numThreads = Math.min(4, Math.ceil(navigator.hardwareConcurrency / 2));
    const start = performance.now();
    const load = async (name) => ort.InferenceSession.create(new Uint8Array(await (await fetch(`/cache/${name}`)).arrayBuffer()), { executionProviders: ["wasm"] });
    const models = { finder: await load(`${find}_det.onnx`), reader: await load(`${size}_rec.onnx`), characters: parseCharacters(await (await fetch(`/cache/${size}.yml`)).text()) };
    window.read = async (name) => {
      const image = await createImageBitmap(await (await fetch(`/cache/${name}`)).blob());
      const from = performance.now();
      return { text: await readImage(ort, models, image), ms: performance.now() - from, size: `${image.width}x${image.height}` };
    };
    return performance.now() - start;
  }, { find, size, max: Number(flag("max")) || 0 });

  const totals = {};
  console.log(`\n== find: ${find}, read: ${size}; loaded in ${Math.round(loadMs)} ms`);
  for (const image of images) {
    const { text, ms, size: pixels } = await page.evaluate((name) => window.read(name), files.get(image.id));
    const total = (totals[image.kind] ??= { read: 0, expected: 0, perfect: 0, images: 0, ms: [] });
    // Each part on its own: the order of the parts of a meme is open.
    const counts = image.text.map((part) => [wordsRead(words(part), words(text)), words(part).length]);
    const read = counts.reduce((sum, [count]) => sum + count, 0);
    const expected = counts.reduce((sum, [, count]) => sum + count, 0);
    total.read += read;
    total.expected += expected;
    total.images += 1;
    total.perfect += read === expected ? 1 : 0;
    total.ms.push(ms);
    console.log(`${read === expected ? "ok  " : "MISS"} ${image.id.padEnd(18)} ${String(read).padStart(3)}/${String(expected).padEnd(3)} ${String(Math.round(ms)).padStart(5)} ms ${pixels}`);
    if (flag("show") || read < expected) console.log(text.replace(/^/gm, "       | "));
  }
  for (const [kind, { read, expected, perfect, images: count, ms }] of Object.entries(totals)) {
    const sorted = ms.sort((one, other) => one - other);
    console.log(`${kind}: ${read}/${expected} words (${((read / expected) * 100).toFixed(1)}%), ${perfect}/${count} images complete, median ${Math.round(sorted[sorted.length >> 1])} ms, slowest ${Math.round(sorted.at(-1))} ms`);
  }
  await page.close();
}
await browser.close();
server.close();
