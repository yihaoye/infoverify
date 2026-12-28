// Opens the shipped extension in Chromium, on its Settings page, where its modules can be
// used. PROFILE=dir keeps the models between runs. Needs Playwright.
import { cp, mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// `source`: another version of the extension, to compare with.
export async function openExtension(source = fileURLToPath(new URL("../../apps/infoverify-chrome-extension", import.meta.url))) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  // A copy, so that a run does not mix with changes made meanwhile.
  const extension = await mkdtemp(join(tmpdir(), "infoverify-extension-"));
  await cp(source, extension, { recursive: true });
  const context = await chromium.launchPersistentContext(process.env.PROFILE || await mkdtemp(join(tmpdir(), "infoverify-")), {
    channel: "chromium",
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/options.html`);
  return { page, close: () => context.close() };
}
