// Wikipedia refuses most requests from shared addresses, so in tests a refused one is
// repeated. The extension does not do that.
const MAX_TRIES = 30;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function answer(route) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(route.request().url(), { headers: { "User-Agent": "wikipedia-quote-test/1.0" } });
    if (response.ok || attempt === MAX_TRIES) {
      await route.fulfill({ status: response.status, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: await response.text() });
      return;
    }
    await wait(1000 * (Number(response.headers.get("retry-after")) || attempt));
  }
}

export async function insistOnWikipedia(page) {
  await page.route("https://en.wikipedia.org/**", answer);
  // The repeated requests take longer than a check would wait.
  await page.evaluate(() => {
    AbortSignal.timeout = () => new AbortController().signal;
  });
}
