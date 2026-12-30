// Stands in for the website with the headlines, for tests in a browser. `folder` is what
// recent.mjs made, with what archive.mjs made in `archive`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ARCHIVE_URL } from "../../apps/infoverify-chrome-extension/src/headlines/archive.js";
import { HEADLINES_URL } from "../../apps/infoverify-chrome-extension/src/headlines/website.js";

// Returns how much was fetched so far: { files, bytes }.
export async function serveHeadlines(page, folder) {
  const fetched = { files: 0, bytes: 0 };
  const serve = (website, part) => page.route(`${website}**`, async (route) => {
    const body = await readFile(join(folder, part, route.request().url().slice(website.length)));
    const [from, to] = route.request().headers().range?.match(/\d+/g).map(Number) ?? [0, body.length];
    const bytes = body.subarray(from, to + 1);
    fetched.files += 1;
    fetched.bytes += bytes.length;
    await route.fulfill({ body: bytes, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "range" } });
  });
  await serve(HEADLINES_URL, "");
  await serve(ARCHIVE_URL, "archive");
  return fetched;
}
