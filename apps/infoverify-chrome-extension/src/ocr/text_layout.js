// ---------- From the OCR models' numbers to readable text ----------
// Plain functions, so that they can be tested without a browser.

// Values that PP-OCRv6 was published with (inference.yml of the detection model).
const TEXT_THRESHOLD = 0.2;
const BOX_THRESHOLD = 0.45;
const UNCLIP_RATIO = 1.4;
const MIN_BOX_SIDE = 3;
// The reading model often runs words together: "providingall". The space is then its second
// choice. Found with tools/ocr-eval; no word was torn apart there.
const SPACE_THRESHOLD = 0.05;
// Only a long line shows reliably at which angle it is written.
const MIN_TILT = (2 * Math.PI) / 180;
const MIN_TILTED_ASPECT = 3;

// The characters the recognition model knows, from its inference.yml. The first output
// means "no character", and the space comes last.
export function parseCharacters(yaml) {
  const lines = yaml.split("\n");
  const start = lines.findIndex((line) => line.trim() === "character_dict:");
  const characters = [];
  for (const line of lines.slice(start + 1)) {
    const item = /^\s*- (.*)$/.exec(line.replace(/\r$/, ""))?.[1];
    if (item === undefined) break;
    if (/^'.*'$/.test(item)) characters.push(item.slice(1, -1).replaceAll("''", "'"));
    else if (/^".*"$/.test(item)) characters.push(JSON.parse(item.replace(/\\U([0-9A-F]{8})/g, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/\\x(..)/g, "\\u00$1")));
    else characters.push(item);
  }
  if (start < 0 || characters.length === 0) throw new Error("The OCR model has no character list.");
  return ["", ...characters, " "];
}

// Boxes around lines of text, from the probability of each pixel to be text:
// { x, y, width, height, angle }, with the centre at x and y.
export function findBoxes(probabilities, mapWidth, mapHeight) {
  const seen = new Uint8Array(probabilities.length);
  const boxes = [];
  for (let first = 0; first < probabilities.length; first += 1) {
    if (seen[first] || probabilities[first] <= TEXT_THRESHOLD) continue;
    const pixels = [first];
    seen[first] = 1;
    let sum = 0;
    for (let index = 0; index < pixels.length; index += 1) {
      const pixel = pixels[index];
      sum += probabilities[pixel];
      const x = pixel % mapWidth;
      const y = (pixel - x) / mapWidth;
      for (let nextY = Math.max(0, y - 1); nextY <= Math.min(mapHeight - 1, y + 1); nextY += 1) {
        for (let nextX = Math.max(0, x - 1); nextX <= Math.min(mapWidth - 1, x + 1); nextX += 1) {
          const next = nextY * mapWidth + nextX;
          if (seen[next] || probabilities[next] <= TEXT_THRESHOLD) continue;
          seen[next] = 1;
          pixels.push(next);
        }
      }
    }
    if (sum / pixels.length < BOX_THRESHOLD) continue;
    const box = boxAround(pixels, mapWidth);
    if (box) boxes.push(box);
  }
  return boxes;
}

function boxAround(pixels, mapWidth) {
  const xOf = (pixel) => pixel % mapWidth;
  const yOf = (pixel) => Math.floor(pixel / mapWidth);
  const extent = (angle) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const pixel of pixels) {
      const along = xOf(pixel) * cos + yOf(pixel) * sin;
      const across = yOf(pixel) * cos - xOf(pixel) * sin;
      left = Math.min(left, along);
      right = Math.max(right, along);
      top = Math.min(top, across);
      bottom = Math.max(bottom, across);
    }
    const [along, across] = [(left + right + 1) / 2, (top + bottom + 1) / 2];
    return { x: along * cos - across * sin, y: along * sin + across * cos, width: right - left + 1, height: bottom - top + 1, angle };
  };
  const angle = tiltOf(pixels, xOf, yOf);
  const tilted = extent(angle);
  const box = Math.abs(angle) >= MIN_TILT && tilted.width >= tilted.height * MIN_TILTED_ASPECT ? tilted : extent(0);
  if (box.width < MIN_BOX_SIDE || box.height < MIN_BOX_SIDE) return null;
  // The model marks only the core of each line.
  const margin = (box.width * box.height * UNCLIP_RATIO) / (2 * (box.width + box.height));
  return { ...box, width: box.width + 2 * margin, height: box.height + 2 * margin };
}

// The direction in which the pixels spread most.
function tiltOf(pixels, xOf, yOf) {
  const meanX = pixels.reduce((sum, pixel) => sum + xOf(pixel), 0) / pixels.length;
  const meanY = pixels.reduce((sum, pixel) => sum + yOf(pixel), 0) / pixels.length;
  let [xx, xy, yy] = [0, 0, 0];
  for (const pixel of pixels) {
    const x = xOf(pixel) - meanX;
    const y = yOf(pixel) - meanY;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  return Math.atan2(2 * xy, xx - yy) / 2;
}

// The text of one line: the likeliest character at each step, where repeats and "no
// character" in between are left out.
export function decodeLine(scores, steps, characters) {
  const count = scores.length / steps;
  let text = "";
  let sum = 0;
  let kept = 0;
  let previous = 0;
  for (let step = 0; step < steps; step += 1) {
    let best = 0;
    for (let index = 1; index < count; index += 1) {
      if (scores[step * count + index] > scores[step * count + best]) best = index;
    }
    // Narrow gaps between words often come second, after "no character".
    if (best === 0 && scores[(step + 1) * count - 1] > SPACE_THRESHOLD) best = count - 1;
    if (best !== 0 && best !== previous) {
      text += characters[best] ?? "";
      sum += scores[step * count + best];
      kept += 1;
    }
    previous = best;
  }
  return { text: fixLookalikes(text.trim()), confidence: kept ? sum / kept : 0 };
}

// In many fonts "AI" and "Al" look the same, and so do "I" and "l". "Al" stays in front of a
// name, as in "Al Gore". The user sees the text before it is checked.
function fixLookalikes(text) {
  return text
    .replace(/(?<![\p{L}\p{N}'’-])Al(?=$|[^\p{L}\p{N}'’-](?!\p{Lu}))/gu, "AI")
    .replace(/(?<![\p{L}\p{N}'’.-])l(?=$|[ '’](?!\p{Lu}))/gu, "I");
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;

function join(left, right) {
  const touches = CJK.test(left.at(-1)) && CJK.test(right.at(0));
  return left + (touches ? "" : " ") + right;
}

const top = (line) => line.y - line.height / 2;
const bottom = (line) => line.y + line.height / 2;
const leftOf = (line) => line.x - line.width / 2;
const rightOf = (line) => line.x + line.width / 2;
const shared = (from, to, otherFrom, otherTo) => Math.min(to, otherTo) - Math.max(from, otherFrom);

function mergeInto(target, line) {
  const [left, right] = [Math.min(leftOf(target), leftOf(line)), Math.max(rightOf(target), rightOf(line))];
  const [from, to] = [Math.min(top(target), top(line)), Math.max(bottom(target), bottom(line))];
  Object.assign(target, { text: join(target.text, line.text), x: (left + right) / 2, y: (from + to) / 2, width: right - left, height: to - from });
}

// What an app or a meme generator writes around the text. The user can add it again.
const LABELS = [
  // Without words, such as the counts under a post: "2.4K 8.1K 31K".
  /^(?!.*(?:\p{L}{2}|\p{Script=Han}))/su,
  // "News Watcher @newswatcher42 · 3h", "@newswatcher42"
  /^[^@]{0,40}@\w{2,}(?:\s*[·.•-]?\s*(?:\d+\s?[smhd]|\p{L}{3,9} \d{1,2}(?:, \d{4})?))?$/u,
  // "10:42 AM · Dec 26, 2026 · 1.2M Views", "175 Retweets 2,546 Likes"
  /^\d{1,2}[:.]\d{2}(?:\s?[AP]M)?\s*[·•-]\s*.{0,60}$/iu,
  /^(?:[\d.,]+[KMB]?\s*(?:views|likes|retweets|reposts|quotes|replies|bookmarks|comments|shares)\s*)+$/iu,
  /^(?:made with mematic|imgflip\.com)$/iu
];

const isLabel = (text) => LABELS.some((label) => label.test(text));

// Puts `lines` ({ text, x, y, width, height }) in reading order. Lines of one paragraph
// are joined, because a sentence often goes on in the next line; paragraphs are separate.
export function toText(lines) {
  const rows = [];
  for (const line of lines.map((entry) => ({ ...entry })).sort((one, other) => leftOf(one) - leftOf(other))) {
    const row = rows.find((other) => {
      const height = Math.min(line.height, other.height);
      return shared(top(line), bottom(line), top(other), bottom(other)) > height * 0.6 && leftOf(line) - rightOf(other) < height;
    });
    if (row) mergeInto(row, line);
    else rows.push(line);
  }
  const paragraphs = [];
  for (const row of rows.sort((one, other) => top(one) - top(other) || leftOf(one) - leftOf(other))) {
    const above = paragraphs.findLast(({ last }) => {
      const height = Math.min(row.height, last.height);
      return Math.max(row.height, last.height) < height * 1.5
        && top(row) - bottom(last) < height * 0.6
        && shared(leftOf(row), rightOf(row), leftOf(last), rightOf(last)) > Math.min(row.width, last.width) * 0.5;
    });
    if (above) {
      above.text = join(above.text, row.text);
      above.last = row;
    } else {
      paragraphs.push({ text: row.text, last: row });
    }
  }
  return paragraphs.map(({ text }) => text).filter((text) => !isLabel(text)).join("\n");
}
