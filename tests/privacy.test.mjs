// The public page is what the store links to, PRIVACY.md is what people edit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const linesOf = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);

test("the public privacy page says the same as PRIVACY.md", async () => {
  const markdown = (await read("apps/infoverify-chrome-extension/PRIVACY.md"))
    .replace(/^(#+|-) /gm, "").replace(/\[(.+?)\]\(.+?\)/g, "$1").replace(/\*\*|`/g, "");
  const page = (await read("docs/index.html"))
    .replace(/^[\s\S]*<body>/, "").replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  assert.deepEqual(linesOf(page), linesOf(markdown));
});
