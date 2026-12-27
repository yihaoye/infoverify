// What is made of the OCR models' output, and which text of an image is offered for checking.
import test from "node:test";
import assert from "node:assert/strict";
import { decodeLine, findBoxes, parseCharacters, toText } from "../apps/infoverify-chrome-extension/src/ocr/text_layout.js";
import { buildImageView } from "../apps/infoverify-chrome-extension/src/ocr/image_view.js";

const line = (text, left, top, width, height = 20) => ({ text, x: left + width / 2, y: top + height / 2, width, height });

// One step per entry: [index of the likeliest character, probability of a space].
function decode(steps, characters) {
  const scores = steps.flatMap(([best, space = 0]) => characters.map((_, index) => (index === best ? 0.9 : index === characters.length - 1 ? space : 0)));
  return decodeLine(scores, steps.length, characters).text;
}

test("the list of characters is read with its quotes", () => {
  const yaml = "PostProcess:\n  name: CTCLabelDecode\n  character_dict:\n  - '!'\n  - ''''\n  - $\n  - 中\n  - \"\\\\\"\nNext: 1\n";
  assert.deepEqual(parseCharacters(yaml), ["", "!", "'", "$", "中", "\\", " "]);
  assert.throws(() => parseCharacters("PostProcess: 1"));
});

test("repeated characters count once, unless there is a gap", () => {
  assert.equal(decode([[1], [1], [0], [1], [2]], ["", "l", "o", " "]), "llo");
});

test("a gap that may be a space becomes one", () => {
  assert.equal(decode([[1], [0, 0.1], [1]], ["", "a", " "]), "a a");
  assert.equal(decode([[1], [0, 0.01], [1]], ["", "a", " "]), "aa");
});

test("AI and I are not left as Al and l", () => {
  const read = (text) => decode([...text].flatMap((char) => [[["", ..."AIlabcdefghijkmnopqrstuvwxyzGS", " "].indexOf(char)], [0]]), ["", ..."AIlabcdefghijkmnopqrstuvwxyzGS", " "]);
  assert.equal(read("watching all the Al startups"), "watching all the AI startups");
  assert.equal(read("said Al Gore"), "said Al Gore");
  assert.equal(read("you and l are"), "you and I are");
});

test("a box is found around text pixels, and noise is not", () => {
  const map = new Float32Array(100 * 40);
  for (let y = 10; y < 16; y += 1) for (let x = 20; x < 80; x += 1) map[y * 100 + x] = 0.9;
  map[35 * 100 + 5] = 0.9;
  const boxes = findBoxes(map, 100, 40);
  assert.equal(boxes.length, 1);
  assert.equal(boxes[0].x, 50);
  assert.equal(boxes[0].y, 13);
  assert.ok(boxes[0].width > 60 && boxes[0].height > 6);
});

test("a tilted line gets a tilted box", () => {
  const map = new Float32Array(200 * 100);
  for (let x = 20; x < 180; x += 1) for (let y = 0; y < 8; y += 1) map[Math.round(30 + x * 0.1 + y) * 200 + x] = 0.9;
  const [box] = findBoxes(map, 200, 100);
  assert.ok(Math.abs(box.angle - Math.atan(0.1)) < 0.02);
});

test("lines of a paragraph are joined, other text stays apart", () => {
  assert.equal(toText([
    line("Two people have died, the", 0, 25, 300), line("company said.", 0, 50, 150),
    line("Ford recalls", 0, 0, 140), line("700,000 cars.", 148, 0, 150),
    line("THE END", 0, 200, 300, 50)
  ]), "Ford recalls 700,000 cars. Two people have died, the company said.\nTHE END");
});

test("columns next to each other are not mixed", () => {
  assert.equal(toText([line("Me all", 0, 0, 100), line("Me at", 300, 0, 100), line("day", 20, 24, 60), line("3am", 320, 24, 60)]), "Me all day\nMe at 3am");
});

test("Chinese lines are joined without a space, and counts are dropped", () => {
  assert.equal(toText([line("气象部门今天发布", 0, 0, 200), line("暴雨预警", 0, 24, 200), line("2.4K 8.1K 31K", 0, 100, 200)]), "气象部门今天发布暴雨预警");
});

test("labels of the app around a post are left out, the post is not", () => {
  const texts = ["News Watcher @newswatcher42· 3h", "@type__error", "10:42 AM · Dec 26, 2026 · 1.2M Views", "175 Retweets 2,546 Likes", "imgflip.com",
    "Ford recalls 700,000 cars", "At 10:42 AM the power went out", "Thanks @NASA for the 3 photos of the Moon"];
  assert.deepEqual(toText(texts.map((text, index) => line(text, 0, index * 100, 300))).split("\n"), texts.slice(5));
});

test("the card asks before it checks, and says when only a part was read", () => {
  const image = { runId: "a", state: "ready", text: "Ford recalls cars", isPart: true };
  const view = buildImageView(image, "en");
  assert.equal(view.form.text, "Ford recalls cars");
  assert.equal(view.notes.length, 2);
  assert.equal(buildImageView({ ...image, text: "" }, "en").form, undefined);
  for (const language of ["en", "es", "ja", "zh"]) assert.ok(buildImageView({ ...image, state: "failed", failure: "access" }, language).notes[0]);
});
