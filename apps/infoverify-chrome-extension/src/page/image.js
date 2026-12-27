// ---------- Reads the image that was right-clicked ----------
// Injected into the page, or the frame with the image, on right-click only.
(() => {
  const MAX_BYTES = 20 * 1024 * 1024;
  const FETCH_MS = 4000;

  // Also inside the open shadow roots that some websites are built of.
  function* imagesIn(root) {
    for (const element of root.querySelectorAll("*")) {
      if (element.matches("img, input[type=image]")) yield element;
      if (element.shadowRoot) yield* imagesIn(element.shadowRoot);
    }
  }

  function visiblePart(element) {
    const rect = element.getBoundingClientRect();
    const [left, top] = [Math.max(0, rect.left), Math.max(0, rect.top)];
    const [right, bottom] = [Math.min(innerWidth, rect.right), Math.min(innerHeight, rect.bottom)];
    return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top), isWhole: right - left >= rect.width - 1 && bottom - top >= rect.height - 1 };
  }

  // The same image can be on the page more than once.
  function find(url) {
    const area = (element) => {
      const { width, height } = visiblePart(element);
      return width * height;
    };
    const same = [...imagesIn(document)].filter((element) => element.currentSrc === url || element.src === url);
    return same.find((element) => element.matches(":hover")) || same.sort((one, other) => area(other) - area(one))[0] || null;
  }

  async function load(url, cache, signal) {
    const response = await fetch(url, { cache, signal });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.size > MAX_BYTES) return null;
    // Fails for what is no image after all, and for SVG, which has no pixels of its own.
    (await createImageBitmap(blob)).close();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // { dataUrl } with the original image. Where its server does not let the page read it,
  // { part } says where it is on screen.
  async function read(url) {
    const signal = AbortSignal.timeout(FETCH_MS);
    // What the page stored may lack the permission that the server gives when asked for it.
    for (const cache of ["force-cache", "reload"]) {
      const dataUrl = await load(url, cache, signal).catch(() => null);
      if (dataUrl) return { dataUrl };
    }
    const element = find(url);
    return { part: element && visiblePart(element), viewWidth: innerWidth };
  }

  globalThis.infoverifyImage = { find, read };
})();
