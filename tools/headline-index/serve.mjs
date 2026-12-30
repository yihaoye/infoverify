// Stands in for the website with the headlines, for tests in a browser. `folder` is what
// lists.mjs and archive.mjs made.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { HEADLINES_URL } from "../../apps/infoverify-chrome-extension/src/headlines/website.js";

// Returns how much was fetched so far: { files, bytes }.
export async function serveHeadlines(page, folder) {
  const fetched = { files: 0, bytes: 0 };
  await page.route(`${HEADLINES_URL}**`, async (route) => {
    const body = await readFile(join(folder, route.request().url().slice(HEADLINES_URL.length)));
    const [from, to] = route.request().headers().range?.match(/\d+/g).map(Number) ?? [0, body.length];
    const part = body.subarray(from, to + 1);
    fetched.files += 1;
    fetched.bytes += part.length;
    await route.fulfill({ body: part, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "range" } });
  });
  return fetched;
}
