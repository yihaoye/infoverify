// The texts of tools/fact-eval, which also tests use.
import { readFileSync } from "node:fs";

export const readData = (path) => JSON.parse(readFileSync(new URL(`../../tools/${path}`, import.meta.url), "utf8"));

const { filler, posts } = readData("fact-eval/long-posts.json");
const contexts = readData("fact-eval/context.json");

// The key point can be anywhere in a text, see CLAUDE.md. The long posts with theirs at
// `place`, "start", "middle", "end" or "far" (after small talk): { id, claim, need, text }.
export function longPosts(place) {
  return posts.map((post) => {
    const { id, background, point } = post;
    const { claim, need } = post.claim ? post : contexts.find((context) => context.id === id);
    const at = { start: 0, middle: 2 }[place] ?? background.length;
    const paragraphs = background.toSpliced(at, 0, point);
    return { id, claim, need: need.map((pattern) => new RegExp(pattern, "i")), text: [...(place === "far" ? filler : []), ...paragraphs].join("\n\n") };
  });
}
