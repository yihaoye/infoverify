// ---------- The website with the lists of headlines ----------
export const HEADLINES_URL = "https://yihaoye.github.io/infoverify-headlines/";

export const unzip = async (response) => new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
